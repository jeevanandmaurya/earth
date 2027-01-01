#!/bin/sh
# Rust with the target wasm32-unknown-unknown; no crates. The page needs only web/src/fast/erode.wasm. To try settings: cargo build --release --bin erode
cd "$(dirname "$0")" && T=${CARGO_TARGET_DIR:-target} && RUSTFLAGS="-C target-feature=+simd128,+bulk-memory,+nontrapping-fptoint -C link-arg=-zstack-size=262144" cargo build --release --offline --target wasm32-unknown-unknown --bin erosion && cp "$T/wasm32-unknown-unknown/release/erosion.wasm" ../../web/src/fast/erode.wasm && ls -l ../../web/src/fast/erode.wasm
