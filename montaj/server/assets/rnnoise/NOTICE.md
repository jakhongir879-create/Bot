# RNNoise model

`sh.rnnn` ("somnolent-hogwash", 2018-09-01) from https://github.com/GregorR/rnnoise-models, used by FFmpeg's `arnndn` filter
to remove background noise from speech. Downloaded 2026-12-03 from
https://raw.githubusercontent.com/GregorR/rnnoise-models/master/somnolent-hogwash-2018-09-01/sh.rnnn

**Before commercial launch: confirm the model's licence in that repository** (RNNoise itself is BSD-3-Clause).
Override the path with `RNNOISE_MODEL=/path/to/model.rnnn`; without a model file the render falls back to FFT denoise only.
