import { join } from 'node:path'
import { builtinModelDir, missingModelFiles } from '../../../../../model-path'

export const MODEL_FILES = {
  det: 'det.onnx',
  cls: 'cls.onnx',
  rec: 'rec.onnx',
  keys: 'ppocrv6_dict.txt',
}

export function resolveModelDir(): string {
  return builtinModelDir('ocr', process.env.OCR_MODEL_DIR)
}

export function modelPath(name: keyof typeof MODEL_FILES): string {
  return join(resolveModelDir(), MODEL_FILES[name])
}

export function missingModels(): string[] {
  return missingModelFiles(resolveModelDir(), MODEL_FILES)
}

export function modelsReady(): boolean {
  return missingModels().length === 0
}
