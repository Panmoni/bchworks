import assert from "node:assert/strict";
import { test } from "node:test";
import { inlineCodeParts } from "./opcodes.mjs";

test("inlineCodeParts puts inline code at odd indexes", () => {
	assert.deepEqual(inlineCodeParts("shift by `bits`, then `size` bytes"), [
		"shift by ",
		"bits",
		", then ",
		"size",
		" bytes",
	]);
	assert.deepEqual(inlineCodeParts("no code here"), ["no code here"]);
});
