#!/usr/bin/env bash
# ============================================================
# deploy.sh — 在服务器上执行，完成首次部署
# 自动适配 Ubuntu/Debian(apt) 与 CentOS/RHEL/Alibaba Cloud Linux(dnf/yum)
# 使用方式（在服务器上，解压后进入 server/ 目录）：
#   bash deploy.sh
# 说明：本包是【预编译包】——前端 app/dist/ 已构建好，无需在服务器再 build。
# ============================================================
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "$0")/.." && pwd)"   # 项目根目录
SERVER_DIR="$DEPLOY_DIR/server"
APP_DIR="$DEPLOY_DIR/app"
LOGS_DIR="$DEPLOY_DIR/logs"

# ── sudo 包装：root 直接跑，非 root 用 sudo ──────────────────────────────────
SUDO=()
if [ "$EUID" -ne 0 ]; then
  if command -v sudo &>/dev/null; then
    SUDO=(sudo)
  else
    echo "当前不是 root 且无 sudo，请用 root 运行。"; exit 1
  fi
fi

# ── 探测包管理器 ─────────────────────────────────────────────────────────────
if   command -v dnf     &>/dev/null; then PKG_MANAGER=dnf
elif command -v yum     &>/dev/null; then PKG_MANAGER=yum
elif command -v apt-get &>/dev/null; then PKG_MANAGER=apt-get
else echo "未找到 dnf/yum/apt-get，无法自动安装依赖。"; exit 1; fi
echo "包管理器：$PKG_MANAGER"

echo ""
echo "=== [1/7] 安装系统依赖（含 better-sqlite3 编译工具）==="
if [ "$PKG_MANAGER" = "apt-get" ]; then
  "${SUDO[@]}" apt-get update -y
  "${SUDO[@]}" apt-get install -y curl tar sqlite3 python3 make g++ build-essential
else
  "${SUDO[@]}" "$PKG_MANAGER" install -y curl tar sqlite python3 make gcc gcc-c++
fi

echo ""
echo "=== [2/7] 检查 Node.js ==="
if ! command -v node &>/dev/null; then
  echo "安装 Node.js 20 LTS..."
  if [ "$PKG_MANAGER" = "apt-get" ]; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | "${SUDO[@]}" -E bash -
    "${SUDO[@]}" apt-get install -y nodejs
  else
    curl -fsSL https://rpm.nodesource.com/setup_20.x | "${SUDO[@]}" bash -
    "${SUDO[@]}" "$PKG_MANAGER" install -y nodejs
  fi
fi
echo "Node: $(node -v)  npm: $(npm -v)"

# ── 国内服务器：走 npmmirror，避免从 GitHub 拉 better-sqlite3 预编译二进制被墙 ──
echo ""
echo "=== [3/7] 配置 npm 国内镜像（better-sqlite3 二进制 + registry）==="
npm config set registry https://registry.npmmirror.com
npm config set better_sqlite3_binary_host_mirror https://registry.npmmirror.com/-/binary/better-sqlite3 || true

echo ""
echo "=== [4/7] 安装 PM2 ==="
if ! command -v pm2 &>/dev/null; then
  "${SUDO[@]}" npm install -g pm2
fi
echo "PM2: $(pm2 -v)"

echo ""
echo "=== [5/7] 安装服务端依赖 ==="
cd "$SERVER_DIR"
# 先试预编译二进制；失败则用已安装的编译工具从源码编译
npm install --omit=dev || npm install --omit=dev --build-from-source

echo ""
echo "=== [6/7] 配置环境变量 ==="
if [ ! -f "$SERVER_DIR/.env" ]; then
  cp "$SERVER_DIR/.env.example" "$SERVER_DIR/.env"
  RANDOM_KEY=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")
  sed -i "s/change-this-to-a-long-random-string/$RANDOM_KEY/" "$SERVER_DIR/.env"
  echo "✓ 已自动生成 .env，EXPORT_KEY 已设置（见 $SERVER_DIR/.env）"
else
  echo "✓ .env 已存在，跳过"
fi

echo ""
echo "=== [7/7] 前端静态文件 ==="
# 本包是预编译包：app/dist/ 已存在，直接用，不在服务器构建。
if [ -f "$APP_DIR/dist/index.html" ]; then
  echo "✓ 检测到预编译的 app/dist/，跳过前端构建"
else
  echo "⚠ 未检测到 app/dist/index.html。"
  echo "  本包应为预编译包，请确认解压完整；或在本地重新运行 pack.sh 重新打包。"
  exit 1
fi

echo ""
echo "=== 启动/重启服务 ==="
mkdir -p "$LOGS_DIR"
cd "$DEPLOY_DIR"

# 更新 ecosystem.config.js 中的 cwd 为实际部署路径
sed -i "s|cwd: .*|cwd: '$DEPLOY_DIR',|" "$SERVER_DIR/ecosystem.config.js"

if pm2 list | grep -q "aiig-survey"; then
  pm2 reload "$SERVER_DIR/ecosystem.config.js" --update-env
  echo "✓ 服务已热重载"
else
  pm2 start "$SERVER_DIR/ecosystem.config.js"
  pm2 save
  echo "✓ 服务已启动"
fi

echo ""
echo "============================================================"
echo "部署完成！"
echo ""
echo "  服务状态：  pm2 status"
echo "  实时日志：  pm2 logs aiig-survey"
echo "  Nginx 配置：${SUDO[*]:-sudo} cp $SERVER_DIR/nginx.conf /etc/nginx/conf.d/survey.conf"
echo ""
echo "  已提交数量：curl 'http://localhost:3001/api/count?key=<EXPORT_KEY>'"
echo "  导出 CSV：  curl 'http://localhost:3001/api/export.csv?key=<EXPORT_KEY>' -o data.csv"
echo ""
echo "  EXPORT_KEY 见：$SERVER_DIR/.env"
echo "============================================================"
