# Build 118 – Qwen visual benchmark
Target device: iPhone 16 Pro Max; minimum deployment iOS 17 (MLX dependency), actual inference requires compatible physical Apple GPU and adequate free process memory.
- Optional download: mlx-community/Qwen3-VL-2B-Instruct-4bit, pinned revision 9c4f5209e57b31f4b9dfba735de3fb983739c9cc; approximately 1.8 GB. MLX Swift 0.31.3, MLX Swift LM 2.31.3 and Swift Transformers 1.2.0. No user image or lyrics are included in the repository.
- Model stored in Application Support, excluded from backup; model download only on explicit request. Inference uses local model directory and offline hub.
- Available-process-memory check (2.8 GB advisory); cache 20 MiB, clear after analysis; increased-memory-limit entitlement.
- Acquisition > Qwen (test), or song options > Test Qwen sulla foto originale. Download the model once over Wi-Fi, then repeat in Airplane Mode. The test creates a separate draft without overwriting the original. Verify actual lyric rows, chord placements and original response. Export the candidate for comparison.
- A zero-lyric result is not accepted automatically. Editable instructions and Apple Intelligence/manual fallback remain.
- Node VM regression tests: build116, build117, build118. Hardware inference, native build, speed and accuracy remain to be verified on iPhone 16 Pro Max/TestFlight.
