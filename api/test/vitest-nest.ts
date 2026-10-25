import ts from 'typescript';
import type { Plugin } from 'vite';
// Vite's default TS transform does not emit the design metadata used by Nest DTO validation.
export function nestMetadata(): Plugin {
  return {
    name: 'nest-typescript-metadata',
    enforce: 'pre',
    transform(source, id) {
      if (
        !id.endsWith('.ts') ||
        id.includes('/node_modules/') ||
        id.includes('/generated/')
      )
        return;
      return {
        code: ts.transpileModule(source, {
          compilerOptions: {
            target: ts.ScriptTarget.ES2023,
            module: ts.ModuleKind.ESNext,
            experimentalDecorators: true,
            emitDecoratorMetadata: true,
            esModuleInterop: true,
            sourceMap: true,
          },
        }).outputText,
        map: null,
      };
    },
  };
}
