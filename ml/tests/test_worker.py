import json
from types import SimpleNamespace
from unittest.mock import Mock
from pathlib import Path
from ml.service import worker

ID = "12345678-1234-1234-1234-123456789abc"

def invoke(body, reply="reply"):
    channel = Mock()
    worker.handle(channel, SimpleNamespace(delivery_tag=1), SimpleNamespace(correlation_id="cid", reply_to=reply), body)
    channel.basic_ack.assert_called_once_with(delivery_tag=1)
    return channel

def test_success(monkeypatch, capsys):
    monkeypatch.setattr(worker.subprocess, "run", Mock())
    monkeypatch.setattr(Path, "read_text", lambda self: json.dumps(dict(width=16,height=16,valid_pixels=256,processing_seconds=0.1,classes=[dict(class_id=1,pixel_count=256)])))
    c=invoke(json.dumps(dict(image=ID+".tif",workspace=ID)))
    assert json.loads(c.basic_publish.call_args.kwargs["body"]) == {"ok": True}
    assert "classCounts" in capsys.readouterr().out

def test_invalid():
    for body in ["bad", json.dumps(dict(image=ID+".tif",workspace="bad")), json.dumps(dict(image="bad",workspace=ID))]:
        c=invoke(body)
        assert json.loads(c.basic_publish.call_args.kwargs["body"]) == {"ok": False}

def test_failure(monkeypatch):
    monkeypatch.setattr(worker.subprocess,"run",Mock(side_effect=TimeoutError))
    c=invoke(json.dumps(dict(image=ID+".tif",workspace=ID)))
    assert json.loads(c.basic_publish.call_args.kwargs["body"]) == {"ok": False}
    c=invoke("bad",None)
    c.basic_publish.assert_not_called()
