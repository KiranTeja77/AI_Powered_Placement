# Camera check files

`blaze_face_short_range.tflite` is MediaPipe's BlazeFace short-range face detector (float16), from
<https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite>.
It is licensed under Apache-2.0 (see the model card at <https://ai.google.dev/edge/mediapipe/solutions/vision/face_detector>).

The WebAssembly files that run it come from the `@mediapipe/tasks-vision` package (Apache-2.0). They are not
committed: `vite.config.ts` serves them in development and copies them into the build, so the page never
loads anything from a CDN.

The detector runs in the student's browser, about once a second. No frame, image or video is uploaded or stored.
