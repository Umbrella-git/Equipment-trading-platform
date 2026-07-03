// Build distribution package
// 1. Build frontend (Vite, no sourcemaps)
// 2. Bundle server to single CJS with esbuild
// 3. Obfuscate the bundle with javascript-obfuscator
// 4. Collect artifacts into dist/

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import obfuscator from 'javascript-obfuscator';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const BUNDLE_RAW = path.join(DIST, 'server.bundle.raw.js');
const BUNDLE_OUT = path.join(DIST, 'server.bundle.js');

// Clean
if (fs.existsSync(DIST)) {
  try {
    fs.rmSync(DIST, { recursive: true, force: true });
  } catch {
    rmDirSafe(DIST);
  }
}
fs.mkdirSync(DIST, { recursive: true });

function rmDirSafe(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      rmDirSafe(p);
    } else {
      try { fs.unlinkSync(p); } catch {}
    }
  }
  try { fs.rmdirSync(dir); } catch {}
}

// Bundle portable Node.js so native modules always match
const NODEJS_DIR = path.join(DIST, 'nodejs');
fs.mkdirSync(NODEJS_DIR, { recursive: true });
const systemNode = process.execPath;
fs.copyFileSync(systemNode, path.join(NODEJS_DIR, 'node.exe'));
console.log('Bundled Node.js:', path.basename(systemNode));

console.log('=== 1/4 Building frontend ===');
execSync('npm run build', { cwd: path.join(ROOT, 'client'), stdio: 'inherit' });

const clientDist = path.join(DIST, 'client', 'dist');
fs.cpSync(path.join(ROOT, 'client', 'dist'), clientDist, { recursive: true });

console.log('=== 2/4 Bundling server with esbuild (CJS) ===');
execSync(
  `npx esbuild server/src/app.js --bundle --platform=node --format=cjs --target=node20 \
  --external:better-sqlite3 --external:sharp \
  --outfile=${BUNDLE_RAW}`,
  { cwd: ROOT, stdio: 'inherit' }
);

console.log('=== 3/4 Obfuscating ===');
const raw = fs.readFileSync(BUNDLE_RAW, 'utf8');
const result = obfuscator.obfuscate(raw, {
  compact: true,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  identifierNamesGenerator: 'hexadecimal',
  renameGlobals: false,
  selfDefending: true,
  stringArray: true,
  stringArrayEncoding: ['base64'],
  stringArrayThreshold: 0.5,
  transformObjectKeys: false,
  unicodeEscapeSequence: false,
});
fs.writeFileSync(BUNDLE_OUT, result.getObfuscatedCode());
fs.unlinkSync(BUNDLE_RAW);

// Copy server node_modules (includes pre-compiled native addons)
console.log('Copying node_modules...');
const distModules = path.join(DIST, 'node_modules');
const serverModules = path.join(ROOT, 'server', 'node_modules');
if (!fs.existsSync(distModules)) {
  fs.mkdirSync(distModules, { recursive: true });
}
copyDirSafe(serverModules, distModules);

function copyDirSafe(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSafe(srcPath, destPath);
    } else {
      try { fs.copyFileSync(srcPath, destPath); } catch (e) {
        if (e.code !== 'EPERM' && e.code !== 'EBUSY') throw e;
      }
    }
  }
}

// Create empty dirs
fs.mkdirSync(path.join(DIST, 'uploads'), { recursive: true });
fs.mkdirSync(path.join(DIST, 'data'), { recursive: true });

// Create package.json for distribution
const distPkg = {
  name: 'd4eq-server',
  version: '1.0.0',
  private: true,
  scripts: {
    start: 'node launcher.cjs',
  },
  dependencies: {
    'better-sqlite3': '^12.10.0',
    sharp: '^0.34.5',
  },
};
fs.writeFileSync(path.join(DIST, 'package.json'), JSON.stringify(distPkg, null, 2));

// Create launcher (CJS, no import needed)
fs.writeFileSync(path.join(DIST, 'launcher.cjs'), `process.env.BUNDLED = '1';
require('./server.bundle.js');
`);

// Create startup batch
const batContent = String.raw`@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
title D4EQ Server
cd /d "%~dp0"

set NODE=nodejs\node.exe
if not exist "%NODE%" (
    echo ERROR: nodejs\node.exe missing. Re-extract the package.
    pause
    exit /b 1
)

echo Node version:
%NODE% -v

if not exist "node_modules\better-sqlite3\build\Release\better_sqlite3.node" (
    echo ERROR: Native module corrupted. Re-extract the package.
    pause
    exit /b 1
)

netsh advfirewall firewall add rule name="D4EQ Server" dir=in action=allow protocol=TCP localport=3001 >nul 2>&1

set PORT=3001
netstat -ano 2>nul | find ":%PORT%" | find "LISTENING" >nul
if !errorlevel! equ 0 (
    echo WARNING: Port %PORT% is already in use. Trying port 3002...
    set PORT=3002
)

set ACTIVATION_SERVER=http://8.154.17.120:3099
echo ============================================
echo   D4EQ Server  Starting...
echo   Port: !PORT!
echo ============================================
start "D4EQ Server" cmd /k "set ACTIVATION_SERVER=%ACTIVATION_SERVER% && set PORT=!PORT! && echo Server starting on port !PORT!... && nodejs\node.exe launcher.cjs && echo. && echo Server stopped. && pause"

echo Waiting for server...
timeout /t 3 /nobreak >nul
start http://localhost:!PORT!

echo.
echo Server running at http://localhost:!PORT!
echo.
echo 按任意键退出...
pause >nul
taskkill /F /IM node.exe >nul 2>&1
`;
fs.writeFileSync(path.join(DIST, '启动.bat'), batContent.replace(/\n/g, '\r\n'));

// Create user guide
fs.writeFileSync(path.join(DIST, '用户手册.txt'), `========================================
  暗黑4装备存货管理系统 — 用户手册
========================================

一、服务器准备
----------------------------------------
系统要求：Windows Server 2016+ / Windows 10/11
磁盘：10GB 以上（截图越多空间需求越大）
网络：需有公网 IP，能访问外网（激活校验用）

服务器选择：

  2核2G（经济型，约 ¥80-120/月）
    够用，Windows 自身占 1-1.5G，剩余跑 Node + SQLite
    日常使用流畅，批量处理大截图时偶有卡顿
    适合个人商贩、日处理 100 件以内

  2核4G（推荐，约 ¥150-200/月）
    充裕，批量上传大图、OCR 识别都不卡
    适合团队协作、日处理 300 件以上

二、部署步骤
----------------------------------------
1. 将整个文件夹复制到服务器任意目录
2. 双击"启动.bat"
3. 浏览器打开 http://服务器IP:3001
   （不知道IP？在服务器上打开 cmd 输入 ipconfig，找到 IPv4 地址；
    云服务器直接看控制台-实例-公网IP）
4. 输入许可证密钥激活
5. 默认账号 admin，密码 admin123

三、脚本做了什么
----------------------------------------
启动.bat 自动完成以下操作：
- 检测并安装 Node.js（如未安装）
- 添加 Windows 防火墙规则（端口 3001）
- 安装程序依赖
- 启动服务

四、脚本做不到的事（需要你手动操作）
----------------------------------------
1. 云服务器安全组
   登录云控制台 → 安全组 → 添加入方向规则：
     端口：3001
     协议：TCP
     授权对象：0.0.0.0/0

2. 服务器开机自启（可选）
   - 打开"任务计划程序"
   - 创建基本任务 → 名称填"D4EQ"
   - 触发器选"计算机启动时"
   - 操作选"启动程序" → 浏览选择"启动.bat"
   - 勾选"使用最高权限运行"

3. 修改默认密码
   首次登录后，点击右上角用户名修改密码

五、百度 OCR 配置（实现自动识别装备属性）
----------------------------------------
OCR 用于自动提取截图中的装备名称和属性。推荐百度 OCR，每月免费 1000 次。

注册步骤：
  1. 打开 https://console.bce.baidu.com
  2. 注册/登录百度智能云账号
  3. 控制台 → 文字识别 → 创建应用
  4. 获取 API Key 和 Secret Key

配置步骤：
  1. 登录系统 → 系统配置
  2. OCR 服务商选"百度 OCR"
  3. 填入 API Key 和 Secret Key
  4. 识别模式选"高精度识别"
  5. 保存配置

> 不配 OCR 也能用，只是上传截图后需手动填写属性。

六、默认账号
----------------------------------------
超级管理员：admin / admin123（拥有全部权限，可管理用户和OCR配置）
普通用户：user / user123

七、常见问题
----------------------------------------
Q: 访问不了？
A: 依次检查：
   1. 防火墙：控制面板 → Windows防火墙 → 入站规则
      确认有"D4EQ Server"规则，没有则手动添加端口3001
   2. 云安全组：登录云控制台确认3001端口已放行
   3. 服务是否在跑：看命令行窗口有没有报错

Q: 许可证过期/停用？
A: 联系客服获取新的许可证密钥，在激活页面重新输入

Q: 换服务器了怎么办？
A: 联系客服注销旧机器，在新服务器重新激活

八、更新版本
----------------------------------------
收到新版本压缩包后：
1. 停止 node.exe 进程（关闭命令行窗口或任务管理器）
2. 解压覆盖原目录（不要覆盖 data.db 和 uploads 文件夹）
3. 重新运行启动.bat
`);

// Create env example
fs.writeFileSync(path.join(DIST, '.env.example'), `# 激活服务器地址（必填，改成你的服务器IP）
ACTIVATION_SERVER=http://你的IP:3099
# 服务端口（可选，默认 3001）
PORT=3001
`);

console.log('=== 4/4 Done ===');
console.log(`Distribution: ${DIST}`);
