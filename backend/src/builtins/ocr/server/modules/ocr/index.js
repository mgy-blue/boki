/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI ocr 1.1.0 implementation for built-in use.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parsePdf = exports.OcrEngine = void 0;
var ocr_engine_1 = require("./engine/ocr.engine");
Object.defineProperty(exports, "OcrEngine", { enumerable: true, get: function () { return ocr_engine_1.OcrEngine; } });
var pdf_util_1 = require("./engine/pdf.util");
Object.defineProperty(exports, "parsePdf", { enumerable: true, get: function () { return pdf_util_1.parsePdf; } });
