# 贡献指南

欢迎提交 issue、插件与 Pull Request。以下是参与 markedit 开发的约定。

## 本地开发

```bash
npm install
npm run dev                 # playground: http://127.0.0.1:5173
npm run docs:dev            # 文档站本地预览
```

提交前请确保以下检查全部通过：

```bash
npm run lint
npm run typecheck
npm run typecheck:plugins
npm run test:coverage
npm run build
npm run test:e2e            # 需要本机 Edge 或 Chrome，也可用 PLAYWRIGHT_CHROMIUM_EXECUTABLE 指定
```

> `npm run typecheck:plugins` 与 `npm run typecheck` 依赖主包与插件的构建产物（`dist/*.d.ts`），如果尚未构建请先运行 `npm run build`。

## 目录结构

```
packages/markedit/            主包 @markedits/markedit（Vue 3 组件、composables、core、worker、store）
packages/plugin-gfm/          @markedits/plugin-gfm
packages/plugin-highlight/    @markedits/plugin-highlight
packages/plugin-math/         @markedits/plugin-math
packages/plugin-mermaid/      @markedits/plugin-mermaid
packages/plugin-upload/       @markedits/plugin-upload
packages/plugin-toc/          @markedits/plugin-toc
playground/                   演示与 E2E 目标应用
e2e/                          Playwright 端到端测试
docs/                         VitePress 文档站（部署到 GitHub Pages）
.github/workflows/            CI（Node 20/22 + E2E）与文档站部署
scripts/                      性能基准脚本
```

## 代码约定

- 技术栈：Vite + Vue 3 + TypeScript，编辑器内核 CodeMirror 6，Markdown 解析 markdown-it，状态 Pinia；样式使用 CSS Modules 与 CSS 变量，不引入完整 UI 组件库。
- 逻辑抽离到 composables（`useEditor` / `usePreview` / `useToolbar` / `useShortcuts` / `useTheme` / `useScrollSync` 等），组件只负责视图。
- 编辑器与预览完全解耦：`MdPreview` 必须可以独立导出使用，不能在预览组件中直接依赖编辑器实例。
- 每个功能都实现为独立的 `MarkeditPlugin` 并发布为独立 npm 包 `@markedits/plugin-<功能名>`；未使用的插件不能被静态引入。
- 新插件需要遵循 `sideEffects: false`、ESM + CJS + `.d.ts` 导出、`peerDependencies` 使用版本范围、动态 `import()` 重依赖，并补齐独立 README、单元测试与 Changeset。
- 代码风格：不写分号、单引号、2 空格缩进，遵守 `eslint.config.js` 配置。

## 测试

- 单元测试使用 Vitest + happy-dom，位于各包的 `test/` 目录；覆盖率阈值在根目录 `vitest.config.ts` 中配置为 80%。
- 测试中创建 CodeMirror 视图时，happy-dom 会同步派发 `selectionchange`，需要 `vi.spyOn(view, 'focus').mockImplementation(() => {})` 避免重入错误。
- E2E 测试使用 Playwright，位于 `e2e/`，配置会自动探测本机 Edge / Chrome，也可设置 `PLAYWRIGHT_CHROMIUM_EXECUTABLE`。
- 大文件基准：`npm run benchmark`（需先启动 `npm run dev`）。

## 提交与版本管理

项目使用 [Changesets](https://github.com/changesets/changesets) 管理各包的独立版本号与 CHANGELOG：

```bash
npm run changeset     # 选择受影响的包、版本级别并填写说明
npm run version       # 应用版本号与 CHANGELOG
npm run release       # 构建并发布
```

- 除文档、CI、测试等不改变包行为的改动外，对公开 API 的修改都应附带 Changeset。
- 提交信息建议使用 `feat:`、`fix:`、`docs:`、`test:`、`chore:` 等前缀，并说明影响范围（例如 `feat(plugin-math): ...`）。
- 主包 `@markedits/markedit` 与插件包 `@markedits/plugin-*` 均在 `@markedits` scope 下，并通过 `publishConfig.access: public` 公开发布（也可显式使用 `npm publish --access public`）。
- 发布前请确认 `npm run build`、`npm run test:coverage` 与 `npm run test:e2e` 全部通过。

## Pull Request 检查清单

- [ ] `npm run lint` 通过
- [ ] `npm run typecheck` 与 `npm run typecheck:plugins` 通过
- [ ] 新增或修改行为有对应单元测试，`npm run test:coverage` 通过
- [ ] 涉及交互或 UI 的改动通过 `npm run test:e2e`
- [ ] 公开 API 变更同步更新 README、对应包 README 与 `docs/`
- [ ] 有行为变更的包附带 Changeset
