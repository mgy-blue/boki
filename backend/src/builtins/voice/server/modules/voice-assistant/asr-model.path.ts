import { join } from 'node:path'
import { builtinModelDir, missingModelFiles } from '../../../../model-path'

export const ASR_MODEL_SUBDIR = 'zipformer-zh-streaming-int8'
export const ASR_MODEL_FILES = {
  encoder: 'encoder.int8.onnx',
  decoder: 'decoder.onnx',
  joiner: 'joiner.int8.onnx',
  tokens: 'tokens.txt',
}

export function resolveAsrModelDir(): string {
  return builtinModelDir(join('asr', ASR_MODEL_SUBDIR), process.env.VOICE_MODEL_DIR)
}

export function asrModelPath(name: keyof typeof ASR_MODEL_FILES): string {
  return join(resolveAsrModelDir(), ASR_MODEL_FILES[name])
}

export function missingAsrModels(): string[] {
  return missingModelFiles(resolveAsrModelDir(), ASR_MODEL_FILES)
}

export function asrReady(): boolean {
  return missingAsrModels().length === 0
}
