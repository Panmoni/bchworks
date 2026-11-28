// Opcodes in the "reserved" group (OP_NOP1–OP_NOP10 expansion slots, reserved
// and undefined bytes) are too thin to rank (PAN-425). Their pages are noindex,
// and astro.config.mjs keeps them out of the sitemap. One rule for both.
/** @param {{ group: string }} opcode */
export const isNoindexOpcode = (opcode) => opcode.group === "reserved";

// Opcode descriptions mark inline code with backticks ("2 to the power
// `bits`"), the same run scripts/i18n/protect.mjs keeps as written (PAN-528).
const INLINE_CODE = /`([^`\n]+)`/;

/**
 * `text` split at its inline code: even indexes are prose, odd ones code.
 * @param {string} text
 */
export const inlineCodeParts = (text) =>
	text.split(new RegExp(INLINE_CODE.source, "g"));
