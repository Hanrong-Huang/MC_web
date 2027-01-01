# Harocraft

A sandbox survival game in the browser. Explore, mine, craft, build and catch creatures in an endless world, alone or with friends. Nothing to install.

### ▶ [Play now](https://hanrong-huang.github.io/MC_web/)

[中文说明](#中文说明)

Works on computers, phones and tablets, in English and Chinese (the key beside Options on the title screen switches). After the first visit it also runs offline.

## Playing

Create a world, pick **Survival** or **Creative**, and follow the hints. Everything else is explained in the game: **H** shows the controls, the recipe book in the inventory (**E**) shows what you can make, and the **Advancements** list gives you goals.

| Key | Action |
|---|---|
| **WASD**, mouse | Move, look |
| **Space** / **Shift** | Jump / sneak |
| Double-tap **W** | Sprint |
| **Left** / **right click** | Mine, attack / place, use, eat, block |
| **E** / **Q** / **1–9** | Inventory / drop / hotbar |
| **T** / **Tab** | Chat and commands / player list |
| **F** | Fly (Creative) |
| **Esc** | Pause, options, save |

Keys can be changed in **Options → Controls**.

**Phone:** play in landscape. Left stick to walk, drag to look, tap to place or use, hold to mine. **Options → Touch** has a layout editor. On an iPhone, use **Share → Add to Home Screen** to play without the browser bars.

**Your worlds** are saved on your device every 25 seconds and when you leave. **Export All** in the Worlds list writes them to one file, as a copy or to move them to another device.

## Playing together

Open **Multiplayer**, pick a server, then a world, or make your own. Your name and password are your account on that server; your things are kept separately in each world.

- Whoever makes a world looks after it: rename it, set a password, remove players, delete it (it can be restored for 7 days).
- **/link** copies a link that brings friends straight into your world.
- **/claim** protects your land, **/tpa** asks to teleport to a friend, **/help** lists the rest.

### Host it yourself

One person runs the server, the others open its address in a browser. Needs [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm run server
```

It prints the address for friends on the same Wi-Fi and the admin password. Worlds are kept in `server-data/`. For friends elsewhere, share it through a tunnel, for example `cloudflared tunnel --url http://localhost:8080` (and start the server with `TRUST_PROXY=1`). All settings are listed at the top of [`server/server.ts`](server/server.ts).

### The online server

The site runs on GitHub Pages, the online worlds on Cloudflare's free plan (`worker/`). Settings are in [`wrangler.toml`](wrangler.toml).

- Deploy with `npx wrangler login` once, then `npm run worker:deploy`. With the repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, a push to `main` does it by itself. Update the server before the site.
- `npx wrangler secret put ADMIN_PASSWORD` sets the password for `/login`.
- The repo variable `VITE_MP_SERVER` holds the server's address for the site.
- In mainland China `*.workers.dev` is often blocked. A custom domain on the Worker solves that.

## Older versions

Every version opens in the browser as it was, single player only. Each keeps its own worlds and settings, so nothing you do there reaches the current game.

| Version | What is in it |
|---|---|
| [1](https://rawcdn.githack.com/Hanrong-Huang/MC_web/old-versions/v1/index.html) | The first game, with the original look |
| [2](https://rawcdn.githack.com/Hanrong-Huang/MC_web/old-versions/v2/index.html) | New light, water, terrain and sound, English and Chinese, phone controls |
| [3](https://rawcdn.githack.com/Hanrong-Huang/MC_web/old-versions/v3/index.html) | The five rifts, homes and the almanac; the old Nether |
| [4](https://rawcdn.githack.com/Hanrong-Huang/MC_web/old-versions/v4/index.html) | A new world below, night beasts, six moves of two abilities; the old interface |

Version 2 also comes with the game as **The Old World** (`public/old`, source on the branch `old-world`).

The code of each is a branch that stays as it is, `version-1` to `version-4`: `git switch --detach origin/version-3` to look around, `git switch -c back-to-3 origin/version-3` to go on from there. To keep a new one: push it as `version-5`, build it, run `node scripts/keep-version.mjs dist v5 "Harocraft v5"`, and add the result as the folder `v5` on the branch `old-versions`. Worlds from a newer version may not open in an older one.

## Development

```bash
npm install
npm run dev        # play at the printed address
npm run build      # check types and build to dist/
```

TypeScript and three.js; terrain, lighting, physics, creatures and textures are written from scratch. A push to `main` publishes the site. Texts are in English in the code, their Chinese is in `src/i18n/zh/`. Tests: [`tests/`](tests/README.md). Music, sounds and licences: [CREDITS.md](CREDITS.md).

## 中文说明

在浏览器里玩的沙盒生存游戏：探索、挖矿、合成、建造、收服生物，单人或联机都行，不用安装。电脑、手机、平板都能玩，标题页设置旁边的按键可以切换中英文。打开过一次之后，没有网络也能玩。

**[打开游戏](https://hanrong-huang.github.io/MC_web/)**，新建一个世界，选**生存**或**创造**，跟着提示走就行。按 **H** 看操作，按 **E** 打开背包和配方书，按键可以在**设置 → 操作**里改。

**手机：** 横屏玩。左侧摇杆走路，拖动转视角，点按放置或使用，长按挖掘。**设置 → 触屏**里可以调整按键布局。iPhone 用 **分享 → 添加到主屏幕**，就没有浏览器栏了。

**存档：** 每 25 秒和离开时自动保存在本机。世界列表里的**全部导出**可以备份，也可以搬到别的设备。

**联机：** 打开**多人联机**，选服务器，再选世界，或者新建自己的世界。名字加密码就是你在这个服务器上的账号。谁建的世界谁管理，可以改名、设密码、踢人、删除（7天内能恢复）。`/link` 复制邀请链接，`/claim` 圈地保护，`/tpa` 传送到朋友身边，`/help` 看全部命令。

**自己开服：** 装好 [Node.js](https://nodejs.org)，在项目文件夹里运行 `npm install`，再运行 `npm run server`。同一个 Wi-Fi 下的朋友用浏览器打开它显示的地址就能一起玩。

**旧版本：** 每一版都能直接在浏览器里打开，只有单人。各版的世界和设置分开存，不会碰到现在的游戏。

| 版本 | 内容 |
|---|---|
| [1](https://rawcdn.githack.com/Hanrong-Huang/MC_web/old-versions/v1/index.html) | 最初的样子，还叫 Voxelcraft |
| [2](https://rawcdn.githack.com/Hanrong-Huang/MC_web/old-versions/v2/index.html) | 新的光影、水、地形和声音，中英文，手机操作 |
| [3](https://rawcdn.githack.com/Hanrong-Huang/MC_web/old-versions/v3/index.html) | 五个裂缝副本、家和图鉴，下界还是老样子 |
| [4](https://rawcdn.githack.com/Hanrong-Huang/MC_web/old-versions/v4/index.html) | 下界换成息壤，夜里的新怪物，六种组合技能，最后一版旧界面 |

第 2 版也放在游戏里，就是**旧世界**。代码在 `version-1` 到 `version-4` 四个分支上，不再改动，`git switch --detach origin/version-3` 就能回到那一版。新版本的存档不一定能在旧版本里打开。
