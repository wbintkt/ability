# 警员能力模型分析系统

基于 `Vite + React + TypeScript + Express + SQLite` 搭建的公安警员能力模型分析系统，当前已包含警员档案、动态能力维度、多人雷达图对比、量化结论、警员新增 / 编辑、服务端数据持久化、备份导入导出等核心能力。

## 本地启动（开发模式）

```bash
npm install

# 终端 1：启动后端 API 服务（端口 3001）
npm run dev:server

# 终端 2：启动前端开发服务（端口 5173，API 代理到 3001）
npm run dev
```

打开浏览器访问 `http://localhost:5173`。

## 生产部署

```bash
npm install
npm run build
npm start
```

Express 服务端同时提供 API 和静态文件服务，访问 `http://localhost:3001` 即可。

## 常用命令

```bash
npm run dev           # 前端开发服务
npm run dev:server    # 后端 API 开发服务（热重载）
npm run build         # 前端构建
npm run preview       # 预览构建产物
npm start             # 生产模式启动（API + 静态文件）
```

## 目录说明

```text
docs/                         需求文档
server/                       后端服务
  ├── index.ts                Express 入口、静态文件服务
  ├── db.ts                   SQLite 数据库初始化与种子数据
  └── routes/
      ├── people.ts           警员 CRUD API
      └── dimensions.ts       能力维度 CRUD API
src/
  ├── api.ts                  前端 API 调用层
  ├── components/             通用业务组件
  ├── data/                   默认能力维度定义
  ├── types/                  TypeScript 类型
  ├── main.tsx                应用入口与页面主逻辑
  └── styles.css              全局样式
data/                         运行时数据（SQLite 数据库文件，.gitignore）
```

## 数据存储

- 数据存储在服务端 SQLite 数据库中（`data/capability.db`）
- 首次启动自动创建数据库并导入种子数据（8 个维度 + 5 名警员）
- 支持 JSON 格式备份导出和导入
- 支持恢复默认样例数据

## 后续建议

- 增加警务内网登录鉴权、单位部门权限、评价周期和审计日志
- 扩展岗位能力模板、历史趋势、Excel 导入导出和警队分析报表
- 接入 AI 分析生成发展建议
