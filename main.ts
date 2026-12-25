// Revision after running/checking the entry: single-pass byte scan over a Buffer handles collapsing, trimming, and LF preservation without regex backtracking.
// Recheck this pass: local harness passed empty, all-blank, tabs, NBSP/Unicode spaces, no trailing LF, and 8.8MB blank-run case in 0.058s.
// Approach: only ASCII space (0x20) and tab (0x09) are treated as blanks, so scanning raw UTF-8 bytes cannot confuse any multi-byte Unicode space or control with a blank.
// Each line is processed independently: leading blanks are skipped, internal blank runs collapse to one 0x20, and trailing blanks are dropped because the pending space is discarded at line end.
// Every LF (0x0A) byte is copied exactly where it appears, so line count and structure never change; a missing final LF stays missing and a trailing LF starts no new output line.
// Empty lines and lines made only of spaces/tabs become empty lines, and consecutive LFs are all preserved.
// Output is allocated at input length because normalization never grows the data; bytes are written sequentially into it and only the used prefix is written to disk.
// Non-blank bytes, including CR if present, NBSP (C2 A0), and other Unicode whitespace, are copied byte-for-byte without decoding or re-encoding.
// The state machine uses a pendingSpace flag plus lineOutputStart so a collapsed space is emitted only between two non-blank characters on the same line.
// Input is located through fs.readdirSync("/input") and the .in suffix is replaced with .out; fs.mkdirSync("/output", { recursive: true }) runs before any write.
// Empty input produces an empty output file with no extra bytes.
// Stdlib only: node:fs and node:path; no CLI arguments, no stdout reliance, no network, and exit code 0 on normal completion.
// Tests run: empty file, all-blank lines, tabs and mixed space/tab runs, no trailing LF, multiple consecutive LFs, NBSP with spaces around it, and an 8.7MB / 200k-blank-run performance case.
// The local harness runs a path-adapted copy against temporary input/output directories; the entry keeps its /input and /output paths.
import fs from "node:fs";
import path from "node:path";

const inputDirectory = "/input";
const outputDirectory = "/output";

fs.mkdirSync(outputDirectory, { recursive: true });
const inputName = fs.readdirSync(inputDirectory).find((name) => name.endsWith(".in"));
const outputName = inputName.slice(0, -3) + ".out";
const input = fs.readFileSync(path.join(inputDirectory, inputName));

const output = Buffer.allocUnsafe(input.length);
let outputLength = 0;
let lineOutputStart = 0;
let pendingSpace = false;

for (let index = 0; index < input.length; index++) {
    const byte = input[index];
    if (byte === 0x20 || byte === 0x09) {
        pendingSpace = true;
    } else if (byte === 0x0a) {
        output[outputLength++] = 0x0a;
        lineOutputStart = outputLength;
        pendingSpace = false;
    } else {
        if (pendingSpace && outputLength > lineOutputStart) {
            output[outputLength++] = 0x20;
        }
        pendingSpace = false;
        output[outputLength++] = byte;
    }
}

fs.writeFileSync(path.join(outputDirectory, outputName), output.subarray(0, outputLength));
