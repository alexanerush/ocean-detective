import numpy as np
from ml.experiments.train import sample

def test_sample_reproducible_and_capped():
    y=np.repeat(np.arange(1,16),100)
    a=sample(y,limit=150)
    assert len(a)==150
    assert len(np.unique(a))==150
    np.testing.assert_array_equal(a,sample(y,limit=150))
    np.testing.assert_array_equal(np.unique(y[a],return_counts=True)[1],np.full(15,10))

def test_rare_class():
    y=np.array([1,2,2,2,0])
    assert set(sample(y,limit=30)) <= {0,1,2,3}
    assert len(sample(y,limit=30))==3
