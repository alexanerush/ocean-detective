import json, time, hashlib
from pathlib import Path
import numpy as np
import rasterio
import joblib
import mlflow
import matplotlib.pyplot as plt
from sklearn.ensemble import RandomForestClassifier, ExtraTreesClassifier, HistGradientBoostingClassifier
from sklearn.dummy import DummyClassifier
from sklearn.model_selection import RandomizedSearchCV, StratifiedGroupKFold
from sklearn.metrics import classification_report, confusion_matrix, ConfusionMatrixDisplay, f1_score, make_scorer

ROOT=Path('/dataset'); OUT=Path('results/ml-milestone'); LABELS=np.arange(1,16); SEED=42

def load(split):
    xs,ys,gs=[],[],[]
    ids=(ROOT/'splits'/f'{split}_X.txt').read_text().split()
    for i,p in enumerate(ids):
        date,tile,num=p.split('_'); scene=f'S2_{date}_{tile}'; base=ROOT/'patches'/scene/f'S2_{p}'
        with rasterio.open(str(base)+'.tif') as src: a=src.read().astype('float32').transpose(1,2,0)
        with rasterio.open(str(base)+'_cl.tif') as src: y=src.read(1)
        valid=np.isin(y,LABELS)&np.isfinite(a).all(axis=2)
        xs.append(a[valid]); ys.append(y[valid]); gs.append(np.full(valid.sum(),i,dtype='int32'))
    x,y,g=map(np.concatenate,(xs,ys,gs))
    scenes=np.array(['_'.join(p.split('_')[:2]) for p in ids]); g=scenes[g]
    print(split,x.shape,dict(zip(*[v.tolist() for v in np.unique(y,return_counts=True)])),flush=True)
    return x,y,g

def sample(y,limit=60000):
    rng=np.random.default_rng(SEED); parts=[]
    for c in LABELS:
        idx=np.flatnonzero(y==c); parts.append(rng.choice(idx,min(len(idx),limit//15),replace=False))
    return rng.permutation(np.concatenate(parts))

def evaluate(model,x,y,name,split):
    t=time.perf_counter(); pred=model.predict(x); elapsed=time.perf_counter()-t
    report=classification_report(y,pred,labels=LABELS,output_dict=True,zero_division=0)
    cm=confusion_matrix(y,pred,labels=LABELS)
    result={'report':report,'confusion_matrix':cm.tolist(),'seconds':elapsed,'pixels':len(y)}
    path=OUT/f'{name}_{split}.json'; path.write_text(json.dumps(result,indent=2)); mlflow.log_artifact(str(path))
    mlflow.log_metrics({f'{split}_macro_f1':report['macro avg']['f1-score'],f'{split}_weighted_f1':report['weighted avg']['f1-score'],f'{split}_seconds':elapsed})
    fig,ax=plt.subplots(figsize=(10,9)); ConfusionMatrixDisplay(cm,display_labels=LABELS).plot(ax=ax,values_format='d',colorbar=False); fig.tight_layout(); path=OUT/f'{name}_{split}_confusion.png'; fig.savefig(path); plt.close(fig); mlflow.log_artifact(str(path))
    return report['macro avg']['f1-score']

def main():
    OUT.mkdir(parents=True,exist_ok=True); mlflow.set_tracking_uri((OUT/'mlruns').resolve().as_uri()); mlflow.set_experiment('MARIDA multiclass')
    x,y,g=load('train'); xv,yv,gv=load('val'); idx=sample(y); xt,yt,gt=x[idx],y[idx],g[idx]; del x,y,g
    cv=StratifiedGroupKFold(3,shuffle=True,random_state=SEED); folds=list(cv.split(xt,yt,gt)); assert all(not set(gt[a])&set(gt[b]) for a,b in folds)
    scorer=make_scorer(f1_score,average='macro',labels=LABELS,zero_division=0)
    specs=[('dummy',DummyClassifier(strategy='most_frequent'),None),('rf',RandomForestClassifier(random_state=SEED,n_jobs=2),{'n_estimators':[40,70],'max_depth':[12,20,None],'min_samples_leaf':[1,2,4]}),('extra',ExtraTreesClassifier(random_state=SEED,n_jobs=2),{'n_estimators':[40,70],'max_depth':[12,20,None],'min_samples_leaf':[1,2,4]}),('hist',HistGradientBoostingClassifier(random_state=SEED,max_iter=40,early_stopping=False),{'max_leaf_nodes':[15,31],'learning_rate':[.1,.2],'l2_regularization':[0,1]})]
    scores={}; models={}
    for name,model,params in specs:
        print('TRAIN',name,flush=True)
        with mlflow.start_run(run_name=name):
            mlflow.log_params({'seed':SEED,'training_pixels':len(yt),'training_scenes':len(set(gt))})
            if params:
                search=RandomizedSearchCV(model,params,n_iter=4,cv=folds,scoring=scorer,n_jobs=1,random_state=SEED,error_score='raise',verbose=1); search.fit(xt,yt); model=search.best_estimator_; mlflow.log_metric('cv_macro_f1',search.best_score_); mlflow.log_params(search.best_params_)
                import pandas as pd
                path=OUT/f'{name}_cv.csv'; pd.DataFrame(search.cv_results_).to_csv(path,index=False); mlflow.log_artifact(str(path))
            else: model.fit(xt,yt)
            scores[name]=evaluate(model,xv,yv,name,'val'); models[name]=model; joblib.dump(model,OUT/f'{name}.joblib'); print(name,scores[name],flush=True)
    prod=Path('ml/models/random_forest_multispectral.joblib'); model=joblib.load(prod); model.n_jobs=2
    with mlflow.start_run(run_name='production_rf'):
        mlflow.log_param('model_sha256',hashlib.sha256(prod.read_bytes()).hexdigest()); scores['production_rf']=evaluate(model,xv,yv,'production_rf','val')
    models['production_rf']=model; best=max((k for k in scores if k!='dummy'),key=scores.get); (OUT/'selection.json').write_text(json.dumps({'validation_macro_f1':scores,'selected':best},indent=2)); print('SELECTED',best,flush=True)
    del xv,yv,gv
    xe,ye,ge=load('test')
    with mlflow.start_run(run_name='heldout_'+best): evaluate(models[best],xe,ye,best,'test')
    print('TRAINING COMPLETE',flush=True)

if __name__=='__main__': main()
