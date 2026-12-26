# Contributing to markedit

感谢你考虑为 markedit 做贡献。完整的中文指南见 [`docs/contributing.md`](docs/contributing.md)，以下为核心约定。

## 开始之前

```bash
npm install
npm run dev                 # playground: http://127.0.0.1:5173
npm run docs:dev            # 文档站: http://localhost:5173/markedit/
```

## 提交前检查

```bash
npm run lint
npm run build               # typecheck 依赖主包与插件的 dist 类型声明
npm run typecheck
npm run typecheck:plugins
npm run test:coverage
npm run test:e2e            # 需要本机 Edge 或 Chrome
npm run docs:build          # 修改文档时
```

## 约定

- 技术栈：Vite + Vue 3 + TypeScript、CodeMirror 6、markdown-it、Pinia、CSS Modules + CSS 变量。
- 逻辑放进 composables，组件只负责视图；`MdPreview` 必须能脱离编辑器独立使用。
- 每个功能实现为独立的 `MarkeditPlugin`，按需引入；官方插件发布为独立包 `@markedits/plugin-<名称>`。
- 插件包要求：ESM + CJS + `.d.ts` 导出、`sideEffects: false`、`peerDependencies` 使用版本范围、重依赖动态 `import()`、独立的 README 与单元测试。
- 代码风格：不写分号、单引号、2 空格缩进；由 `eslint.config.js` 约束。
- 测试：Vitest（happy-dom）位于各包 `test/`，Playwright E2E 位于 `e2e/`。
- 行为变更需要附带 Changeset：`npm run changeset`。
- 提交信息建议使用 `feat:` / `fix:` / `docs:` / `test:` / `chore:` 前缀，并注明范围，例如 `feat(plugin-math): ...`。

## 发布

```bash
npm run changeset
npm run version
npm run release
```

主包 `@markedits/markedit` 与六个插件包 `@markedits/plugin-*` 均发布在 `@markedits` scope 下，并已在 `publishConfig.access` 中声明 `public`（也可显式使用 `npm publish --access public`）。各包版本号彼此独立，由 Changesets 管理。
