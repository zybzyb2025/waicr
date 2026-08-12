# AIIG Survey Backend

AI Governance Expert Q-Sort Survey 的后端服务。

## 技术栈

- Node.js 18+
- Express
- SQLite (better-sqlite3)

## 部署到 Render

### 1. 推送到 GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/你的用户名/aiig-survey-backend.git
git push -u origin main
```

### 2. Render 部署

1. 登录 [render.com](https://render.com)
2. 点击 **New +** → **Web Service**
3. 选择 **GitHub**，连接你的仓库 `aiig-survey-backend`
4. 配置：
   - **Name**: `aiig-survey-backend`
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Plan**: Free
5. 添加环境变量：
   - `EXPORT_KEY` = 你的导出密钥（任意字符串）
   - `CORS_ORIGIN` = `*`
6. 点击 **Deploy**

### 3. 数据持久化（重要）

Render 免费版会休眠，需要添加磁盘来持久化 SQLite 数据库：

1. 服务页面 → **Disks** → **Add Disk**
2. **Name**: `survey-data`
3. **Mount Path**: `/opt/render/project/src/server`
4. **Size**: 1 GB

## API 接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/submit` | POST | 提交问卷 |
| `/api/count?key=xxx` | GET | 查看提交数量 |
| `/api/export.csv?key=xxx` | GET | 导出完整 CSV |
| `/api/export-pqm?key=xxx` | GET | 导出 PQMethod .dat |
| `/api/export-expert-wide.csv?key=xxx` | GET | 导出专家评估 |
| `/api/export-qsort-matrix.csv?key=xxx` | GET | 导出 Q-Sort 矩阵 |

## 前端配置

在前端 `index.html` 中设置后端地址：

```javascript
var API_BASE_URL = 'https://aiig-survey-backend.onrender.com';
```
