# 文件变更归档助手技术方案

## 1. 技术目标

构建一个本地桌面 Demo，用于验证部门文件变更归档流程。MVP 以规则化归档为核心，确保目录结构、文件命名、版本号和变更台账可配置、可追溯。

## 2. 总体架构

```text
Electron 桌面端
  -> React 渲染进程
  -> Preload 安全桥接
  -> Electron 主进程
  -> 归档核心模块
  -> 本地文件系统
  -> 本地台账文件
```

后续 AI 增强作为独立模块接入，不影响基础归档闭环。

## 3. 技术选型

- 桌面端：Electron
- UI：React + TypeScript
- 构建：Vite
- 打包：electron-builder
- 本地数据：JSON / CSV
- 后续 Excel 导出：可引入 `xlsx`

说明：

- Demo 阶段优先做桌面体验和规则验证。
- 正式部署环境如需兼容 Windows 7，需要单独验证 Electron 版本兼容性。
- 若 Windows 7 兼容风险较高，可调整为内网 Web 应用加文件上传/下载模式。

## 4. 模块设计

### 4.1 桌面 UI

页面：

- 归档工作台
- 新建归档
- 规则配置
- 变更台账
- 历史版本

### 4.2 归档核心模块

职责：

- 解析归档模板。
- 替换模板变量。
- 生成目标目录。
- 生成目标文件名。
- 计算建议版本号。
- 复制文件。
- 写入变更台账。

核心接口：

```ts
interface ArchiveInput {
  sourcePath: string;
  projectName: string;
  workflowStage: string;
  contentLabel: string;
  changePurpose: string;
  changeSummary: string;
  archivedBy: string;
  note?: string;
}

interface ArchiveRule {
  rootDir: string;
  directoryTemplate: string;
  filenameTemplate: string;
  ledgerFilename: string;
}

interface ArchivePreview {
  targetDir: string;
  targetFilename: string;
  targetPath: string;
  version: string;
}
```

### 4.3 模板引擎

MVP 使用轻量变量替换，不引入复杂模板语言。

支持变量：

- `{项目名称}`
- `{流程阶段}`
- `{文件内容}`
- `{年份}`
- `{月份}`
- `{日期}`
- `{时间}`
- `{文件类型}`
- `{归档人}`
- `{版本号}`
- `{修改目的}`
- `{扩展名}`

模板示例：

```text
目录模板：{项目名称}/{流程阶段}/{年份}/{月份}/{文件内容}
文件模板：{项目名称}_{流程阶段}_{文件内容}_{日期}_{修改目的}_v{版本号}{扩展名}
```

### 4.4 台账模块

MVP 使用 JSON 存储，便于 Demo 和开发。

后续可扩展：

- CSV 导出
- Excel 导出
- SQLite 本地数据库
- 内网数据库

台账记录：

```ts
interface ArchiveRecord {
  archivedAt: string;
  projectName: string;
  workflowStage: string;
  contentLabel: string;
  originalFilename: string;
  archivedFilename: string;
  version: string;
  changePurpose: string;
  changeSummary: string;
  archivedBy: string;
  fileType: string;
  fileSize: number;
  targetPath: string;
  note?: string;
}
```

## 5. 数据流

### 5.1 归档预览

```text
用户填写表单
  -> Renderer 请求预览
  -> Main Process 读取规则配置
  -> Archive Core 生成目录和文件名
  -> Renderer 展示预览
```

### 5.2 执行归档

```text
用户确认归档
  -> Main Process 创建目标目录
  -> 复制文件到目标目录
  -> 写入台账记录
  -> Renderer 刷新历史记录
```

## 6. 目录结构建议

```text
wechat_agent/
  apps/
    desktop/
      src/
        main/
        preload/
        renderer/
  packages/
    archive-core/
    shared/
  docs/
    PRD.md
    TECH_DESIGN.md
    ROADMAP.md
```

## 7. 文件类型策略

MVP 对所有文件类型采用统一归档流程：

- CAD：记录元信息和人工修改说明。
- Word：记录元信息，后续支持文本差异。
- Excel：记录元信息，后续支持表格差异。
- PDF：记录元信息，后续支持文本提取。
- 压缩包：记录元信息，后续支持文件清单比较。
- 其他文件：记录元信息和人工说明。

## 8. 配置设计

配置文件建议保存在应用数据目录。

默认配置：

```json
{
  "rootDir": "D:/ArchiveDemo",
  "directoryTemplate": "{项目名称}/{流程阶段}/{年份}/{月份}/{文件内容}",
  "filenameTemplate": "{项目名称}_{流程阶段}_{文件内容}_{日期}_{修改目的}_v{版本号}{扩展名}",
  "ledgerFilename": "archive-ledger.json",
  "projects": ["项目A", "项目B"],
  "workflowStages": ["设计阶段", "评审阶段", "发布阶段", "归档阶段"],
  "contentLabels": ["需求说明", "设计图纸", "测试记录", "交付资料"]
}
```

## 9. 风险与对策

### 9.1 文件类型复杂

不同文件类型差异分析难度不同。MVP 不做全类型内容比较，先统一解决归档、命名、版本和台账。

### 9.2 目录规则变化

目录结构通过模板配置，不写死在代码中。

### 9.3 文件名非法字符

模板变量替换后需要清理 Windows 文件名非法字符：

```text
< > : " / \ | ? *
```

### 9.4 同名冲突

如果目标路径已存在，系统应提示用户或自动递增版本号。

## 10. 迭代计划

### 10.1 迭代 1：归档 Demo 闭环

- 新建归档表单
- 规则配置表单
- 路径和文件名预览
- 模拟归档记录生成

### 10.2 迭代 2：真实文件归档

- 选择本地文件
- 复制到目标目录
- 写入 JSON 台账
- 历史记录展示

### 10.3 迭代 3：台账增强

- CSV/Excel 导出
- 历史记录筛选
- 项目和阶段配置

### 10.4 迭代 4：AI 和差异增强

- 修改描述润色
- Word 文本差异摘要
- Excel 变化摘要
- 压缩包文件清单比较

