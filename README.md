# 文件变更归档助手

一个面向部门文件治理的 Windows 桌面工具，用于把文件变更归档流程标准化。

## 当前能力

- 选择待归档文件
- 自动从文件名推断文件内容
- 配置归档根目录、目录模板和文件命名模板
- 维护项目列表和流程阶段列表
- 执行真实文件复制归档
- 自动生成版本号和变更台账
- 防止覆盖已存在的目标文件
- 复制后校验文件大小
- 写台账前自动备份，并使用临时文件替换正式台账
- 台账搜索、项目筛选、阶段筛选
- 导出 CSV
- 打开归档文件或归档目录

## 开发命令

```bash
npm install
npm run dev
npm run dev:electron -w @wechat-agent/desktop
```

## 构建与打包

```bash
npm run typecheck
npm run build
npm run package -w @wechat-agent/desktop
```

安装包输出位置：

```text
apps/desktop/release/Archive Assistant Setup 0.1.0.exe
```

## 技术栈

- Electron 22
- React
- TypeScript
- Vite
- electron-builder

## 文档

- [产品需求文档](docs/PRD.md)
- [技术方案](docs/TECH_DESIGN.md)
- [开发路线图](docs/ROADMAP.md)

