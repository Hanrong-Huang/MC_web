# Harocraft

A Minecraft-style sandbox that runs in your browser. Explore, mine, craft, build and survive in an endless procedurally generated world, with nothing to install.

### ▶ [Play now: hanrong-huang.github.io/MC_web](https://hanrong-huang.github.io/MC_web/)

Works in any modern desktop browser. Phones and tablets get Bedrock-style touch controls (see [Phones and tablets](#phones-and-tablets)). Textures, mobs and sounds are generated in code; the music is composed in code and played on a mix of synth voices and real sampled instruments (piano, harp, flute, cello, strings — see [CREDITS.md](CREDITS.md)).

## Getting started

1. Open the link above and create a world. Pick **Survival** for the full challenge or **Creative** to build freely.
2. Click the game to capture the mouse. Press **Esc** at any time to pause.
3. On your first day, punch a tree for logs, craft planks and a crafting table, make a wooden pickaxe, and build a shelter before night falls.

### Your worlds

Worlds are saved in your browser: every 60 seconds, when you choose **Save and Quit**, and when you switch away from the page. They stay on that device and in that browser.

- **Export All** in the Worlds list writes every world into one file, to keep or to move to another device. **Import** adds the worlds in such a file; nothing is replaced. Each world also has its own Export button.
- **Restore** (the arrow beside a world) goes back to an earlier copy, which the game keeps by itself. The two copies change places, so you can switch back.
- **Options → Saves** shows whether the browser has promised to keep your worlds, how much space they take, and whether the game is ready to play offline.
- A world can be open in one tab at a time. Opening it in another offers to move it there.

### Offline and updates

After one visit the game opens and your worlds play without a network, music included. Multiplayer needs a connection. A new version is fetched in the background and used the next time the page loads; if the title screen is already open it shows **Update ready**. This works on `https` addresses and on `localhost`, not on a plain `http://192.168…` address.

## Controls

| Key | Action |
|---|---|
| **WASD** + mouse | Move and look |
| **Space** | Jump (swim up / fly up) |
| Double-tap **W** | Sprint |
| **Shift** | Sneak (you won't fall off edges) |
| **Left click** | Mine blocks / attack |
| **Right click** | Place blocks · use items · open chests and furnaces · eat · draw a bow · block with a shield |
| **Middle click** | Pick the block you're looking at |
| **E** | Inventory and crafting |
| **1–9** / scroll | Choose hotbar slot |
| **Q** / **Ctrl+Q** | Drop one item / the whole stack |
| In the inventory | Click to pick up or put down, right-click for half or one. Drag a stack to another slot, or drag a held stack over several slots to share it out (one each with the right button). Shift-click to quick-move |
| **T** | Chat |
| **Tab** (hold) | Player list |
| **F** | Fly (Creative) |
| **H** | Controls help |
| **F1** / **F2** | Hide the HUD / save a screenshot |
| **F3** | Debug info |
| **Esc** | Pause, options and save |

Every key above except the hotbar, Esc and F1–F3 can be rebound in **Options → Controls → Key Binds**. There is also **Sneak: Hold / Toggle**, and an optional Sprint key (unbound by default). Ctrl is deliberately not used for movement, because the browser closes the tab on Ctrl+W.

### Phones and tablets

The touch layout follows Minecraft Bedrock on a phone. Play in landscape. The game goes fullscreen (and locks landscape on Android) when you first lift your finger; if you leave fullscreen, the **⛶** button at the top left brings it back. **iPhone:** Safari does not let web pages go fullscreen, so the **⛶** button opens a short guide instead. The best way is **Share → Add to Home Screen**, then start the game from that icon: it runs without any browser bars. (The home-screen app keeps its own saves; move worlds with **Export All** and **Import**.) The quick way is the page menu at the left of the address bar → **Hide Toolbar**. Game sound plays even with the silent switch on.

| Touch | Action |
|---|---|
| **Left stick** | Walk (a light push walks slowly). Push to the rim to sprint. Push on up to the lock and let go to keep running |
| **Drag** anywhere else | Look around |
| **Tap** | Place a block, use an item, open doors and chests, or hit the mob you tapped |
| **Hold** | Break the block under your finger, keep attacking, eat, draw a bow, raise a shield |
| **Jump** | Jump, swim up, fly up. Double-tap to fly (Creative) |
| **Sneak** | Toggle sneaking. While flying or swimming it means *down*; while riding it dismounts |
| **Action button** (Feed / Ride / Trade / Tame…) | Appears when a mob is in the middle of the screen |
| **Swap button** | Goes back to the item you held before |
| **Hotbar** | Tap or slide to choose. Hold a slot and let go to throw: once it has filled white, one item; once it has turned red, the whole stack. Sliding never drops. The **bag** opens the inventory |
| **Top left** | Pause, chat, flight, **pick block** (press it, then tap a block; with crosshair aim it picks at once), fullscreen |
| **Pause menu** | Options, controls, advancements, **screenshot** (opens the share sheet so you can save it to your photos), **hide HUD** (the eye button brings it back) |
| In the inventory | Tap to pick up or put down. Drag to carry a stack, or to share out the one you are holding. Hold to split. Double-tap to quick-move. Hold a crafting result to craft as many as you can. Tap outside the panels to throw the stack you are holding |

**Options → Touch** has a **layout editor**: drag every button where your thumbs are, resize it, or reset it. The same page has left-handed mode, the classic **D-pad**, separate **attack and use buttons**, taps at the **crosshair** (Bedrock's split controls), button size and opacity, look speed, smoothing and flick boost, **gyro aiming** (off until you turn it on), run lock, auto-jump, vibration and fullscreen. A short guide shows the basics the first time you play; you can show it again from there. On a laptop with a touch screen, the game switches to whichever you used last, finger or mouse.

#### 手机 / 平板操作（中文）

触屏布局参照手机版 Minecraft（基岩版）。请横屏游玩。手指第一次抬起时自动全屏（安卓上同时锁定横屏）；退出全屏后，左上角的 **⛶** 按钮可以重新进入。**iPhone：** Safari 不允许网页全屏，所以 **⛶** 按钮会弹出说明。推荐：**分享 → 添加到主屏幕**，之后从主屏幕图标启动，完全没有浏览器栏（主屏幕应用的存档与 Safari 分开，可用 **Export All / Import** 转移世界）。快速：点地址栏左边的页面菜单 → **隐藏工具栏**。手机开着静音键也有游戏声音。

- **左侧摇杆**：移动，轻推慢走，推到边缘冲刺；继续往上推到锁标再松手，会一直向前跑
- **其他区域拖动**：转动视角
- **点按**：放置方块、使用物品、开门和箱子，点到生物就攻击
- **长按**：挖掘手指下的方块、持续攻击、吃东西、拉弓、举盾
- **跳跃键**：跳跃、上浮、飞行时上升，创造模式双击开启飞行
- **潜行键**：切换潜行；飞行或游泳时为下降，骑乘时为下坐骑
- **动作按钮**（喂食 / 骑乘 / 交易 / 驯服…）：生物在屏幕中央时出现
- **交换按钮**：切回上一个拿着的物品
- **快捷栏**：点按或滑动切换；按住格子再松手丢出：变白后松手丢一个，变红后松手丢整组；滑动时不会丢东西；**背包图标** 打开背包
- **左上角**：暂停、聊天、飞行、**选取方块**（先按它再点一个方块；准星模式下直接选取）、全屏
- **暂停菜单**：选项、操作说明、进度、**截图**（弹出分享面板，可保存到相册）、**隐藏界面**（点眼睛按钮恢复）
- **背包里**：点按拿起或放下，拖动可以搬走一组，手上有物品时拖过多个格子会平均分开，长按分堆，双击快速转移，长按合成结果一次合成全部，点面板外面把手上的物品丢出去

在 **选项 → Touch** 里可以打开 **布局编辑器**，把每个按钮拖到顺手的位置、调整大小或恢复默认。同一页还有左手模式、经典 **十字键（D-pad）**、单独的 **攻击和使用按钮**、让点按作用于准星（基岩版的“分离控制”）、按键大小和透明度、视角速度、平滑和快速滑动加速、**陀螺仪瞄准**（默认关闭）、锁定奔跑、自动跳跃、振动和全屏。第一次游玩时会有简短的操作引导，之后也可以在这里重新打开。带触屏的笔记本会自动切换到你最近使用的方式（手指或鼠标）。

## What you can do

- **Explore** a big, varied world: plains, meadows, flower and dark forests, savanna, jungles, swamps, deserts, badlands mesas, snowy taiga, ice spikes and mountains. Look for volcanoes, craters, sky islands, stone arches, cliff waterfalls, geodes and lush caves.
- **Discover buildings** with loot: villages, temples, mineshafts, shipwrecks, a woodland mansion, raider outposts, lighthouses, windmill farms, river forts, sunken ruins, an underground library and a deep ancient vault.
- **Survive** your health, hunger and the night. Zombies, skeletons, burstpods and spiders come out after dark.
- **Craft** tools from wood up to diamond, plus armor, a bow and a shield. Brew potions and enchant your gear with experience. The recipe book shows what you can make.
- **Build** with bricks, stone bricks, slabs, stairs, fences, glass panes, colored wool, terracotta, ice, lanterns and more. Wire up redstone: levers, buttons, pressure plates, torches, repeaters, comparators, observers, daylight detectors, lamps, pistons and tunable note blocks. Open iron doors with a button, or light the TNT. Lay rails (powered, detector and activator too) and ride minecarts.
- **Farm and tame**: grow wheat, pumpkins and melons, bake cake, breed animals, tame wolves and cats, ride horses, shear sheep and chase rabbits.
- **Catch mobs** with the Mob Catcher: throw the orb, watch it wobble and click, then release the mob as a loyal pet that fights beside you.
- **Swim** in water that flows like Minecraft's: sources spread 7 blocks and seek the nearest drop, pour over ledges into waterfalls, carry you, mobs and dropped items downstream, and fill in between two sources for an infinite supply. Its colour follows the climate (murky in swamps, turquoise where it's hot), it reflects the sky and splashes when you dive in. Lava creeps slowly (faster in the Nether), sets nearby wood alight, and turns to obsidian, cobblestone or stone where it meets water. Springs in cliffs and caves feed natural waterfalls and lavafalls.
- **Glide, map and warp**: fly with a glider and fireworks, chart the land with a map and teleport with warp pearls.
- **Venture to the Nether** through an obsidian portal of any size. Cross lava oceans in the Nether Wastes, Crimson and Warped Forests, Soul Sand Valley and Basalt Deltas. Raid fortresses and bastions, barter gold with piglins, ride striders over lava, and face blazes, wither skeletons, hoglins and magma cubes. Climb weeping and twisting vines (shears keep them whole, bone meal grows them), saw crimson and warped stems into fireproof planks for slabs, stairs, fences, gates, doors and trapdoors, mine ancient debris for netherite gear, and set your Nether spawn with a respawn anchor.
- **Relax** to music and ambient sound that follow the biome, weather and time of day: cozy rain, howling blizzards, waves, birdsong and echoing caves. The music is composed live and played on real sampled piano, harp, flute, cello and strings.

### Graphics and performance

Options → Video has **Render Scale** (Auto lowers the resolution while the frame rate drops and raises it again when there's headroom, or pick 100 / 75 / 50 %) and **Graphics: Fancy / Fast** (Fast skips water caustics and reflections, underwater light and heat haze). **Shadows**, **Effects** (glow and colour grading) and **Particles** start high on a computer and low on a phone, and can be set one by one. Fancy on a desktop also smooths block edges (MSAA, from the next world you open). Lowering Render Distance helps most on older phones; the game remembers it.

## Play together (multiplayer)

### Join the online world

There is one shared, always-on world everyone can join. Nothing to install:

1. Open **[the game](https://hanrong-huang.github.io/MC_web/)**.
2. On the **Multiplayer** card, type **Your Name** and a **Password**, then press **Join Server**. A new name creates your character; next time the same name and password bring you back. Leave **Server Address** blank to join the online world.
3. You spawn in the shared world. Anyone else online shows up with their name above their head.

If the connection drops, a small *Reconnecting…* tag appears and you keep playing; what you did meanwhile is sent when it is back.

In game: **T** to chat and hold **Tab** for the player list. Type `/` for suggestions (**Tab** or a tap picks one) or `/help` for the full list, which stays open. The ones you'll use most:

| Command | What it does |
|---|---|
| `/tpa <player>` | Ask to teleport to a player (they answer with a tap, or `/tpaccept` / `/tpdeny`) |
| `/sethome`, `/home`, `/spawn` | Save this spot as your home, go back to it, go to the world spawn |
| `/back` | Back to where you died or teleported from |
| `/warp <name>`, `/warps` | Public places the admins set up |
| `/claim [radius]` | Protect the land around you: only you and people you `/trust` can build, open chests or blow things up there. Three claims each; `/unclaim` gives one up, `/claims` shows them |
| `/msg <player> <text>`, `/r <text>` | Whisper, answer the last whisper |
| `/who`, `/ping` | Who's online, how fast the server answers |
| `/password`, `/login` | Change your password, become an admin (a private box opens; nothing goes through the chat) |

Admins also get teleports (`/tp`, `/tphere`), `/time`, `/weather`, `/gamemode`, `/give`, `/heal`, `/say`, `/setspawn`, `/setwarp`, `/delwarp`, `/seed`, and for keeping order `/kick`, `/ban`, `/unban`, `/bans`, `/mute`, `/unmute`, `/resetpw`, `/op`, `/deop`. Single-player worlds have the ones that make sense there.

**What is shared:** everything you see. That means the world (every block anyone places, breaks or uses: doors, levers, chests and their contents, TNT craters), mobs and animals, dropped items, arrows and fireballs, lit TNT and minecarts, the day/night clock and the weather, chat, and each other's players with name tags. A zombie chasing your friend is the same zombie on your screen; hit it and it's the same fight. Each dropped item can be picked up by one player only. The night is skipped once everyone in the Overworld is in bed.

**Your progress:** your inventory, position and spawn are saved on the server under your name and password (kept only as a salted hash). Characters from before there were passwords are still there: the first person to join with that name sets its password, so claim yours soon. Forgot it? An admin can give you a temporary one with `/resetpw`. Signing in on another device moves you there.

> **Mainland China:** if **Join Server** can't connect, the server's `*.workers.dev` address is being blocked on your network. See [Hosting the online world](#hosting-the-online-world-cloudflare) for serving it from a custom domain.

#### 联机玩法（中文）

1. 打开 **[游戏页面](https://hanrong-huang.github.io/MC_web/)**。
2. 在 **Multiplayer** 卡片里填上 **Your Name**（你的名字）和 **Password**（密码），点 **Join Server**。新名字会创建新角色，下次用同样的名字和密码就能接着玩。Server Address 留空，就是加入在线世界。
3. 进去后就在同一个世界里了，其他玩家头顶会显示名字。生物、动物、掉落物、箭、TNT、矿车、天气和昼夜全部同步：朋友身边的僵尸在你屏幕上也是同一只，每个掉落物只能被一个人捡到。

掉线时会出现 *Reconnecting…*，可以继续玩，连上后会自动补发。

游戏里按 **T** 聊天，按住 **Tab** 看在线玩家。输入 `/` 会出现提示（按 **Tab** 或点一下选中），`/help` 会打开完整的命令列表：

- `/tpa <玩家名>` 请求传送到某个玩家身边，对方点一下或输入 `/tpaccept` 同意、`/tpdeny` 拒绝
- `/sethome` 把当前位置设为家，`/home` 回家，`/spawn` 回到出生点，`/back` 回到死亡或传送前的地方
- `/claim` 圈一块自己的地，别人不能在里面拆建、开箱子或炸；`/trust <玩家名>` 让朋友也能建造
- `/msg <玩家名> <内容>` 私聊，`/r` 回复，`/who` 看谁在线
- `/password` 修改密码，`/login` 成为管理员（密码在服主那里），都会弹出单独的输入框，不会出现在聊天里

以前没有密码的角色都还在：第一个用那个名字进入的人设置密码，所以请尽快进去设好自己的。忘了密码可以找管理员用 `/resetpw` 给一个临时密码。

### Hosting the online world (Cloudflare)

The game is served from GitHub Pages and the world runs on Cloudflare as a Worker + Durable Object (`worker/index.ts`), on the free plan. It is live at `wss://voxelcraft.voxelcraft.workers.dev`. The Pages build bakes that address in from the repo variable `VITE_MP_SERVER`, which is why the Multiplayer card needs no address.

- **Deploy server changes:** `npx wrangler login` once, then `npm run worker:deploy`. To make pushes to `main` deploy it automatically, add the repo secrets `CLOUDFLARE_API_TOKEN` (a token from the *Edit Cloudflare Workers* template) and `CLOUDFLARE_ACCOUNT_ID`. Without them the *Deploy multiplayer server* workflow only type-checks. Deploy the server before (or together with) the site. Everyone online is dropped for a moment and comes back by themselves.
- **The stored world is kept** when the server is updated: tables are only added. A world keeps the terrain version it was made with, so the land doesn't change; a world made on a new server (another `WORLD_NAME`) gets the newest terrain.
- **Move the world to another server:** change the `VITE_MP_SERVER` variable (Settings → Secrets and variables → Actions → Variables) and re-run *Deploy site*. A direct link also works: `https://hanrong-huang.github.io/MC_web/?server=wss://…`.
- **Admin password** (for `/login`) is the Worker secret `ADMIN_PASSWORD`: set or change it with `npx wrangler secret put ADMIN_PASSWORD`.
- **World settings** live in `wrangler.toml` (`MODE`, `SEED`, `MAX_PLAYERS`, `WORLD_NAME`). With nobody online the world sleeps and the day clock pauses. The free plan covers a group of friends easily: a player near others costs about 9 small messages a second, one alone about 1, and 20 messages count as one of the 100,000 requests a day. See Cloudflare's pricing page for the daily request and storage-write limits.
- **Mainland China:** `*.workers.dev` is often blocked there. Add a domain to the Cloudflare account and attach it to the Worker under *Workers & Pages → voxelcraft → Settings → Domains & Routes → Custom domain* (e.g. `mc.example.com`). Then point `VITE_MP_SERVER` at `wss://mc.example.com` and re-run *Deploy site*.
- `npm run worker:dev` runs the same server locally on port 8787.

### Host it yourself

For a private world (LAN party, or a server you control), one person runs the server and everyone else joins it from their browser.

**1. Start the server** (needs [Node.js](https://nodejs.org) 18+):

```bash
npm install
npm run server          # builds the game, then serves it + the world on port 8080
```

It prints something like `play: http://localhost:8080/`. The world is saved in `server-data/world.json` (every 30 s and on Ctrl+C) and keeps going between sessions.

**2. Join.** Open the server's address in a browser, fill in **Your Name** on the **Multiplayer** card and press **Join Server**. Leave **Server Address** blank when the page came from the server itself.

- **Same Wi-Fi / LAN:** friends open `http://<the host's LAN IP>:8080/`, e.g. `http://192.168.1.23:8080/` (on Windows, `ipconfig` shows the IP; allow Node through the firewall if asked).
- **Over the internet:** forward TCP port 8080 on the router to the host, or expose it with a tunnel such as `cloudflared tunnel --url http://localhost:8080` or `ngrok http 8080`, then share the https link it prints. It can also run on any small VPS or container host (Fly.io, Railway, …) with `npm run server`.
- The Play-now page on GitHub Pages can also join a server: type its address (e.g. `wss://your-tunnel.example.com`) into **Server Address**.

Server options (environment variables): `PORT` (8080), `WORLD` (world file name), `SEED`, `MODE` (`survival`/`creative` for new players), `MAX_PLAYERS` (16), `DATA_DIR`, `ADMIN_PASSWORD` (for `/login`; if unset, a random one is printed when the server starts). Behind a tunnel or reverse proxy also set `TRUST_PROXY=1`, so that bans and wrong-password locks see the players' own addresses. Over plain `http://` passwords cross the network readable, so use one of the https tunnels outside your home. The chat commands are the ones listed above.

## Run it locally

```bash
npm install
npm run dev        # open the printed localhost URL
```

`npm run build` type-checks the project and outputs a static site to `dist/`. Every push to `main` deploys it to GitHub Pages. The game's name is set in one place, `src/brand.ts`. Test harnesses are organized under [`tests/`](tests/README.md).

Built from scratch with **TypeScript + Three.js**. Three.js is only the WebGL wrapper; the world generation, meshing, lighting, physics, mob AI, crafting and saving are all hand-written.
