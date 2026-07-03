# 暗黑4装备存货管理系统

## 项目定位

后台存货管理系统（不是交易平台/电商）。工作流：供应商提供装备截图 → 批量上传 → OCR识别 → 审核确认 → 入库 → 管理员手动去其他网站上架。

## 技术栈

React 18 + Vite + Ant Design 6.x + React Router 6 | Node.js + Express + better-sqlite3 | JWT 认证 | multer 图片上传

## 核心规则

1. **纯后台管理**：不要引入购物车、下单、支付等电商功能。
2. **UI 必须用 Ant Design**：不手写原生表格/弹窗。
3. **5 品类 + Tab 切换**：equipment / unique / rune / aspect / other，字段定义在 `server/src/controllers/items.js` 的 `CATEGORY_FIELDS`，前端通过 `GET /api/items/fields` 获取。
4. **状态流**：pending → approved/rejected → listed → sold，变更时自动记录时间戳。
5. **数据库**：单表 `items`，JSON 列 `properties` 存品类字段，`deleted` 软删除。新增品类只改 `CATEGORY_FIELDS` 和前端 `CATEGORY_COLUMNS`，不改表结构。
6. **OCR**：接口预留，当前 mock 模式，provider 通过 settings 表配置（mock/baidu/tesseract/custom）。
7. **权限**：价格仅 admin 显示，source 自动填登录用户名。
8. **Bash 权限**：项目目录内 npm/node/git/文件操作直接执行，无需确认。
9. **生产数据库保护**：ECS 生产环境 `C:\app\equipment-trading-platform\server\data.db` 为真实用户数据。任何涉及删除、覆盖、清空生产数据库的操作（包括 `taskkill /F /IM node.exe` 可能波及数据、`rm` data.db、drop table、seed 脚本覆盖等），必须立即停止并明确警告，等待用户二次确认后才能执行。

## 服务

前端 :5173 (Vite) | 后端 :3001 (Express + node --watch) | 启动：`npm run dev`

## 种子账号

admin/admin123 (管理员) | user/user123 (普通用户)

## 回复风格

回复精简，只陈述变化和结果，不加说明性文字，不写多行总结，不写注释。
