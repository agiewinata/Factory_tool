// Lets plain Node (scripts and tests) use files of src/ that import each other without the .ts at the end, or with @/.
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';

const SRC = new URL('../src/', import.meta.url).href;
registerHooks({
  resolve(name, context, next) {
    const local = name.startsWith('@/') ? new URL(name.slice(2), SRC) : /^\.\.?\//.test(name) && context.parentURL?.startsWith(SRC) ? new URL(name, context.parentURL) : null;
    const file = local && new URL(`${local.href}.ts`);
    return next(file && existsSync(file) ? file.href : local?.href ?? name, context);
  },
});
