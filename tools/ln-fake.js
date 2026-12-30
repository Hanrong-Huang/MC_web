(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res) => function __init() {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // src/i18n/zh/ui.ts
  var ui, ui_default;
  var init_ui = __esm({
    "src/i18n/zh/ui.ts"() {
      "use strict";
      ui = {};
      ui_default = ui;
    }
  });

  // src/i18n/zh/things.ts
  var things, things_default;
  var init_things = __esm({
    "src/i18n/zh/things.ts"() {
      "use strict";
      things = {};
      things_default = things;
    }
  });

  // src/i18n/zh/play.ts
  var play, play_default;
  var init_play = __esm({
    "src/i18n/zh/play.ts"() {
      "use strict";
      play = {};
      play_default = play;
    }
  });

  // src/i18n/zh/net.ts
  var net, net_default;
  var init_net = __esm({
    "src/i18n/zh/net.ts"() {
      "use strict";
      net = {
        // --- the list of worlds ---
        "Multiplayer": "\u591A\u4EBA\u8054\u673A",
        "Official Server": "\u5B98\u65B9\u670D\u52A1\u5668",
        "the Official Server": "\u5B98\u65B9\u670D\u52A1\u5668",
        "This Server": "\u672C\u670D\u52A1\u5668",
        "Refresh": "\u5237\u65B0",
        "Back": "\u8FD4\u56DE",
        "{server}: answers in {n} ms. Press to choose another server.": "{server}\uFF1A\u54CD\u5E94{n}\u6BEB\u79D2\u3002\u70B9\u51FB\u6362\u4E00\u4E2A\u670D\u52A1\u5668\u3002",
        "{server}: checking. Press to choose another server.": "{server}\uFF1A\u6B63\u5728\u68C0\u67E5\u3002\u70B9\u51FB\u6362\u4E00\u4E2A\u670D\u52A1\u5668\u3002",
        "{server}: not available. Press to choose another server.": "{server}\uFF1A\u65E0\u6CD5\u4F7F\u7528\u3002\u70B9\u51FB\u6362\u4E00\u4E2A\u670D\u52A1\u5668\u3002",
        "Find a world or a player": "\u67E5\u627E\u4E16\u754C\u6216\u73A9\u5BB6",
        "No world like that.": "\u6CA1\u6709\u627E\u5230\u8FD9\u6837\u7684\u4E16\u754C\u3002",
        "There are no worlds here yet. Make the first one!": "\u8FD9\u91CC\u8FD8\u6CA1\u6709\u4E16\u754C\u3002\u6765\u521B\u5EFA\u7B2C\u4E00\u4E2A\u5427\uFF01",
        "Deleted worlds ({n})": "\u5DF2\u5220\u9664\u7684\u4E16\u754C\uFF08{n}\uFF09",
        "Sign In": "\u767B\u5F55",
        "Sign in to this server": "\u767B\u5F55\u8FD9\u4E2A\u670D\u52A1\u5668",
        "Signed in as {name}": "\u5DF2\u767B\u5F55\u4E3A{name}",
        "Signed in as {name}, an admin of this server": "\u5DF2\u767B\u5F55\u4E3A{name}\uFF0C\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u7BA1\u7406\u5458",
        "New World": "\u65B0\u5EFA\u4E16\u754C",
        "More": "\u66F4\u591A",
        "Join": "\u52A0\u5165",
        "Joining\u2026": "\u6B63\u5728\u52A0\u5165\u2026",
        "Joining {world}\u2026": "\u6B63\u5728\u52A0\u5165{world}\u2026",
        "Needs a password": "\u9700\u8981\u5BC6\u7801",
        "Needs a password.": "\u9700\u8981\u5BC6\u7801\u3002",
        "Survival": "\u751F\u5B58",
        "Creative": "\u521B\u9020",
        "played {when}": "{when}\u73A9\u8FC7",
        "new##world": "\u65B0\u4E16\u754C",
        "by {name}": "\u7531{name}\u521B\u5EFA",
        "just now": "\u521A\u521A",
        "{n} minute ago": "{n}\u5206\u949F\u524D",
        "{n} minutes ago": "{n}\u5206\u949F\u524D",
        "{n} hour ago": "{n}\u5C0F\u65F6\u524D",
        "{n} hours ago": "{n}\u5C0F\u65F6\u524D",
        "{n} days ago": "{n}\u5929\u524D",
        "{n} seconds": "{n}\u79D2",
        "{n} minute": "{n}\u5206\u949F",
        "{n} minutes": "{n}\u5206\u949F",
        "{n} world": "{n}\u4E2A\u4E16\u754C",
        "{n} worlds": "{n}\u4E2A\u4E16\u754C",
        "Share, change or delete this world": "\u5206\u4EAB\u3001\u4FEE\u6539\u6216\u5220\u9664\u8FD9\u4E2A\u4E16\u754C",
        "About this world, and a link for friends": "\u67E5\u770B\u8FD9\u4E2A\u4E16\u754C\uFF0C\u590D\u5236\u7ED9\u597D\u53CB\u7684\u94FE\u63A5",
        "The world in that link is not here any more.": "\u94FE\u63A5\u91CC\u7684\u90A3\u4E2A\u4E16\u754C\u5DF2\u7ECF\u4E0D\u5728\u4E86\u3002",
        'This page has no game server behind it. Add one under Servers, or start your own with "npm run server".': "\u8FD9\u4E2A\u7F51\u9875\u6CA1\u6709\u81EA\u5E26\u7684\u6E38\u620F\u670D\u52A1\u5668\u3002\u4F60\u53EF\u4EE5\u5728\u201C\u670D\u52A1\u5668\u201D\u91CC\u6DFB\u52A0\u4E00\u4E2A\uFF0C\u6216\u8005\u7528 \u201Cnpm run server\u201D \u81EA\u5DF1\u5F00\u4E00\u4E2A\u3002",
        "Reload": "\u91CD\u65B0\u52A0\u8F7D",
        "Open {address}": "\u6253\u5F00{address}",
        "Add Server": "\u6DFB\u52A0\u670D\u52A1\u5668",
        "Try Again": "\u91CD\u8BD5",
        "Other Servers": "\u5176\u4ED6\u670D\u52A1\u5668",
        // --- one world ---
        "Made by {name}.": "\u7531{name}\u521B\u5EFA\u3002",
        "{n} of {most} players: {list}": "\u73A9\u5BB6{n}/{most}\uFF1A{list}",
        "Nobody is in there right now.": "\u73B0\u5728\u91CC\u9762\u6CA1\u6709\u4EBA\u3002",
        "Nobody is in there right now, last played {when}.": "\u73B0\u5728\u91CC\u9762\u6CA1\u6709\u4EBA\uFF0C{when}\u6709\u4EBA\u73A9\u8FC7\u3002",
        "Room for {n}.": "\u6700\u591A{n}\u4EBA\u3002",
        "Copy Link": "\u590D\u5236\u94FE\u63A5",
        "Link copied. It only works on this computer.": "\u94FE\u63A5\u5DF2\u590D\u5236\u3002\u5B83\u53EA\u80FD\u5728\u8FD9\u53F0\u7535\u8111\u4E0A\u7528\u3002",
        "Link copied. It opens this world for your friends.": "\u94FE\u63A5\u5DF2\u590D\u5236\u3002\u597D\u53CB\u6253\u5F00\u5B83\u5C31\u80FD\u8FDB\u5165\u8FD9\u4E2A\u4E16\u754C\u3002",
        "World name": "\u4E16\u754C\u540D\u79F0",
        "Password": "\u5BC6\u7801",
        "New password": "\u65B0\u5BC6\u7801",
        "World password": "\u4E16\u754C\u5BC6\u7801",
        "Leave blank to keep it": "\u7559\u7A7A\u5219\u4E0D\u4FEE\u6539",
        "None: open to everyone": "\u65E0\u5BC6\u7801\uFF1A\u6240\u6709\u4EBA\u90FD\u80FD\u8FDB",
        "Mode for new players": "\u65B0\u73A9\u5BB6\u7684\u6A21\u5F0F",
        "Most players at once": "\u4EBA\u6570\u4E0A\u9650",
        "Remove the password": "\u53D6\u6D88\u5BC6\u7801",
        "Remove the password: open to everyone": "\u53D6\u6D88\u5BC6\u7801\uFF1A\u6240\u6709\u4EBA\u90FD\u80FD\u8FDB",
        "Save Changes": "\u4FDD\u5B58\u4FEE\u6539",
        "Saving\u2026": "\u6B63\u5728\u4FDD\u5B58\u2026",
        "Saved.": "\u5DF2\u4FDD\u5B58\u3002",
        "Nothing to change.": "\u6CA1\u6709\u8981\u4FEE\u6539\u7684\u5185\u5BB9\u3002",
        "Ask {name} for it. You only need it once.": "\u53EF\u4EE5\u5411{name}\u8981\u5BC6\u7801\u3002\u53EA\u9700\u8981\u8F93\u5165\u4E00\u6B21\u3002",
        "You only need it once.": "\u53EA\u9700\u8981\u8F93\u5165\u4E00\u6B21\u3002",
        "Delete World": "\u5220\u9664\u4E16\u754C",
        "{world}, with everything built and everyone's things in it.": "{world}\uFF0C\u8FDE\u540C\u91CC\u9762\u7684\u6240\u6709\u5EFA\u7B51\u548C\u6BCF\u4E2A\u4EBA\u7684\u7269\u54C1\u3002",
        "The player in there has to leave.": "\u91CC\u9762\u7684\u73A9\u5BB6\u4F1A\u88AB\u8BF7\u51FA\u53BB\u3002",
        "The {n} players in there have to leave.": "\u91CC\u9762\u7684{n}\u540D\u73A9\u5BB6\u4F1A\u88AB\u8BF7\u51FA\u53BB\u3002",
        "You can bring it back for {n} days. After that it is gone for good.": "{n}\u5929\u5185\u53EF\u4EE5\u6062\u590D\uFF0C\u4E4B\u540E\u5C31\u6C38\u8FDC\u6D88\u5931\u4E86\u3002",
        "Type its name to delete it: {world}": "\u8F93\u5165\u5B83\u7684\u540D\u79F0\u6765\u5220\u9664\uFF1A{world}",
        "That is not the name of the world.": "\u8FD9\u4E0D\u662F\u8FD9\u4E2A\u4E16\u754C\u7684\u540D\u79F0\u3002",
        "Deleting\u2026": "\u6B63\u5728\u5220\u9664\u2026",
        "{world} is deleted. You can bring it back for {n} days.": "{world}\u5DF2\u5220\u9664\uFF0C{n}\u5929\u5185\u53EF\u4EE5\u6062\u590D\u3002",
        "Deleted Worlds": "\u5DF2\u5220\u9664\u7684\u4E16\u754C",
        "Nothing here.": "\u8FD9\u91CC\u4EC0\u4E48\u90FD\u6CA1\u6709\u3002",
        "Gone for good within a day": "\u4E00\u5929\u5185\u5C06\u6C38\u8FDC\u6D88\u5931",
        "Gone for good in {n} days": "{n}\u5929\u540E\u5C06\u6C38\u8FDC\u6D88\u5931",
        "{when}, by {name}": "{when}\uFF0C\u7531{name}\u521B\u5EFA",
        "Restore": "\u6062\u590D",
        "Restoring\u2026": "\u6B63\u5728\u6062\u590D\u2026",
        "{world} is back.": "{world}\u5DF2\u6062\u590D\u3002",
        // --- a new world ---
        "{name}'s World": "{name}\u7684\u4E16\u754C",
        "Seed": "\u79CD\u5B50",
        "Leave blank for a random one": "\u7559\u7A7A\u5219\u968F\u673A",
        "Game Mode": "\u6E38\u620F\u6A21\u5F0F",
        "Gather, craft and survive the nights together.": "\u4E00\u8D77\u91C7\u96C6\u3001\u5236\u4F5C\uFF0C\u71AC\u8FC7\u6BCF\u4E2A\u591C\u665A\u3002",
        "Every block and free flight for everyone.": "\u6240\u6709\u4EBA\u90FD\u80FD\u7528\u5168\u90E8\u65B9\u5757\uFF0C\u81EA\u7531\u98DE\u884C\u3002",
        "Password (optional)": "\u5BC6\u7801\uFF08\u53EF\u9009\uFF09",
        "None: everyone on this server can join": "\u65E0\u5BC6\u7801\uFF1A\u8FD9\u4E2A\u670D\u52A1\u5668\u4E0A\u7684\u4EBA\u90FD\u80FD\u52A0\u5165",
        "You run it: you can kick, ban, set the time and change its settings.": "\u8FD9\u4E2A\u4E16\u754C\u7531\u4F60\u7BA1\u7406\uFF1A\u4F60\u53EF\u4EE5\u8E22\u4EBA\u3001\u5C01\u7981\u3001\u8C03\u6574\u65F6\u95F4\u548C\u4FEE\u6539\u8BBE\u7F6E\u3002",
        "You run it: you can kick, ban, set the time and change its settings. {n} of your {most} worlds used.": "\u8FD9\u4E2A\u4E16\u754C\u7531\u4F60\u7BA1\u7406\uFF1A\u4F60\u53EF\u4EE5\u8E22\u4EBA\u3001\u5C01\u7981\u3001\u8C03\u6574\u65F6\u95F4\u548C\u4FEE\u6539\u8BBE\u7F6E\u3002\u4F60\u5DF2\u521B\u5EFA{n}/{most}\u4E2A\u4E16\u754C\u3002",
        "Create World": "\u521B\u5EFA\u4E16\u754C",
        "Creating\u2026": "\u6B63\u5728\u521B\u5EFA\u2026",
        // --- signing in ---
        "Your name": "\u4F60\u7684\u540D\u5B57",
        "Pick a name": "\u8D77\u4E2A\u540D\u5B57",
        "Stay signed in on this device": "\u5728\u8FD9\u53F0\u8BBE\u5907\u4E0A\u4FDD\u6301\u767B\u5F55",
        "{server}: one account for all its worlds. New here? Pick a name and a password.": "{server}\uFF1A\u4E00\u4E2A\u8D26\u53F7\u53EF\u4EE5\u73A9\u8FD9\u91CC\u7684\u6240\u6709\u4E16\u754C\u3002\u7B2C\u4E00\u6B21\u6765\uFF1F\u8D77\u4E2A\u540D\u5B57\uFF0C\u8BBE\u4E2A\u5BC6\u7801\u5C31\u884C\u3002",
        "Create Account": "\u521B\u5EFA\u8D26\u53F7",
        "Create Account and Join {world}": "\u521B\u5EFA\u8D26\u53F7\u5E76\u52A0\u5165{world}",
        "Sign In and Join {world}": "\u767B\u5F55\u5E76\u52A0\u5165{world}",
        "One moment\u2026": "\u8BF7\u7A0D\u7B49\u2026",
        "Type a name first.": "\u5148\u8F93\u5165\u540D\u5B57\u3002",
        "Pick a password first ({n} characters or more).": "\u5148\u8BBE\u4E2A\u5BC6\u7801\uFF08\u81F3\u5C11{n}\u4E2A\u5B57\u7B26\uFF09\u3002",
        "Enter the password for {name}.": "\u8BF7\u8F93\u5165{name}\u7684\u5BC6\u7801\u3002",
        "Nobody is called {name} here yet: this makes the account. Pick a password you will remember.": "\u8FD9\u91CC\u8FD8\u6CA1\u6709\u4EBA\u53EB{name}\uFF0C\u73B0\u5728\u5C31\u4F1A\u521B\u5EFA\u8FD9\u4E2A\u8D26\u53F7\u3002\u8BBE\u4E00\u4E2A\u4F60\u8BB0\u5F97\u4F4F\u7684\u5BC6\u7801\u3002",
        "Nobody is called {name} here yet. Press again to create that account.": "\u8FD9\u91CC\u8FD8\u6CA1\u6709\u4EBA\u53EB{name}\u3002\u518D\u6309\u4E00\u6B21\u5C31\u521B\u5EFA\u8FD9\u4E2A\u8D26\u53F7\u3002",
        "Welcome back, {name}.": "\u6B22\u8FCE\u56DE\u6765\uFF0C{name}\u3002",
        "Your sign-in has run out. Sign in again.": "\u767B\u5F55\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u3002",
        "Account": "\u8D26\u53F7",
        "You are signed in to {server}. This account works in all its worlds; what you carry stays in each world.": "\u4F60\u5DF2\u767B\u5F55{server}\u3002\u8FD9\u4E2A\u8D26\u53F7\u53EF\u4EE5\u73A9\u8FD9\u91CC\u7684\u6240\u6709\u4E16\u754C\uFF0C\u968F\u8EAB\u7269\u54C1\u7559\u5728\u5404\u81EA\u7684\u4E16\u754C\u91CC\u3002",
        "You are an admin of this server: you can change and delete every world here. /logout in a world ends that.": "\u4F60\u662F\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u7BA1\u7406\u5458\uFF0C\u53EF\u4EE5\u4FEE\u6539\u548C\u5220\u9664\u8FD9\u91CC\u7684\u4EFB\u4F55\u4E16\u754C\u3002\u5728\u4E16\u754C\u91CC\u8F93\u5165 /logout \u53EF\u4EE5\u9000\u51FA\u7BA1\u7406\u5458\u3002",
        "To change your password, type /password in a world. If you forget it, an admin of the server can give you a new one.": "\u60F3\u6539\u5BC6\u7801\uFF0C\u5C31\u5728\u4E16\u754C\u91CC\u8F93\u5165 /password\u3002\u5982\u679C\u5FD8\u4E86\u5BC6\u7801\uFF0C\u670D\u52A1\u5668\u7BA1\u7406\u5458\u53EF\u4EE5\u7ED9\u4F60\u4E00\u4E2A\u65B0\u7684\u3002",
        "Sign Out": "\u9000\u51FA\u767B\u5F55",
        "Show": "\u663E\u793A",
        "Hide": "\u9690\u85CF",
        // --- servers ---
        "Servers": "\u670D\u52A1\u5668",
        "Add": "\u6DFB\u52A0",
        "Add a server": "\u6DFB\u52A0\u670D\u52A1\u5668",
        "Edit": "\u7F16\u8F91",
        "Edit Server": "\u7F16\u8F91\u670D\u52A1\u5668",
        "Rename or remove this server": "\u7ED9\u8FD9\u4E2A\u670D\u52A1\u5668\u6539\u540D\u6216\u79FB\u9664\u5B83",
        "Choose": "\u9009\u62E9",
        "Chosen": "\u5DF2\u9009\u62E9",
        "{online} online, {n} world, {ms} ms": "{online}\u4EBA\u5728\u7EBF\uFF0C{n}\u4E2A\u4E16\u754C\uFF0C{ms}\u6BEB\u79D2",
        "{online} online, {n} worlds, {ms} ms": "{online}\u4EBA\u5728\u7EBF\uFF0C{n}\u4E2A\u4E16\u754C\uFF0C{ms}\u6BEB\u79D2",
        "Checking\u2026": "\u6B63\u5728\u68C0\u67E5\u2026",
        "Needs an update": "\u9700\u8981\u66F4\u65B0",
        "Newer than this page: reload": "\u6BD4\u8FD9\u4E2A\u9875\u9762\u65B0\uFF0C\u8BF7\u91CD\u65B0\u52A0\u8F7D",
        "Plays on its own page": "\u8981\u5728\u5B83\u81EA\u5DF1\u7684\u7F51\u9875\u4E0A\u73A9",
        "Not reachable": "\u65E0\u6CD5\u8FDE\u63A5",
        "Address": "\u5730\u5740",
        "192.168.1.23 or play.example.com": "192.168.1.23 \u6216 play.example.com",
        "Name (optional)": "\u540D\u79F0\uFF08\u53EF\u9009\uFF09",
        "What you call it": "\u4F60\u5BF9\u5B83\u7684\u79F0\u547C",
        "Whoever runs the server can tell you its address: it is printed when the server starts.": "\u5730\u5740\u53EF\u4EE5\u95EE\u5F00\u670D\u52A1\u5668\u7684\u4EBA\uFF1A\u670D\u52A1\u5668\u542F\u52A8\u65F6\u4F1A\u663E\u793A\u51FA\u6765\u3002",
        "Save": "\u4FDD\u5B58",
        "Remove": "\u79FB\u9664",
        "Remove Server": "\u79FB\u9664\u670D\u52A1\u5668",
        "Remove {server} from your list?": "\u628A{server}\u4ECE\u5217\u8868\u4E2D\u79FB\u9664\uFF1F",
        "Its worlds stay where they are. You can add it again at any time.": "\u5B83\u7684\u4E16\u754C\u4E0D\u53D7\u5F71\u54CD\uFF0C\u4F60\u968F\u65F6\u53EF\u4EE5\u91CD\u65B0\u6DFB\u52A0\u3002",
        "That does not look like a server address.": "\u8FD9\u770B\u8D77\u6765\u4E0D\u662F\u670D\u52A1\u5668\u5730\u5740\u3002",
        "That server is in your list already.": "\u8FD9\u4E2A\u670D\u52A1\u5668\u5DF2\u7ECF\u5728\u5217\u8868\u91CC\u4E86\u3002",
        // --- what can go wrong with a connection ---
        "You are offline. Multiplayer needs a connection; your own worlds play without one.": "\u4F60\u73B0\u5728\u6CA1\u6709\u8054\u7F51\u3002\u591A\u4EBA\u8054\u673A\u9700\u8981\u7F51\u7EDC\uFF0C\u4F60\u81EA\u5DF1\u7684\u4E16\u754C\u4E0D\u8054\u7F51\u4E5F\u80FD\u73A9\u3002",
        "This server can't be reached right now.": "\u73B0\u5728\u8FDE\u4E0D\u4E0A\u8FD9\u4E2A\u670D\u52A1\u5668\u3002",
        "This page is secure (https), so the browser won't let it reach a server without https. Open the server's own page instead.": "\u8FD9\u4E2A\u7F51\u9875\u7528\u7684\u662F https\uFF0C\u6D4F\u89C8\u5668\u4E0D\u5141\u8BB8\u5B83\u8FDE\u63A5\u6CA1\u6709 https \u7684\u670D\u52A1\u5668\u3002\u8BF7\u76F4\u63A5\u6253\u5F00\u90A3\u4E2A\u670D\u52A1\u5668\u81EA\u5DF1\u7684\u7F51\u9875\u3002",
        "There is no game server at this address.": "\u8FD9\u4E2A\u5730\u5740\u4E0A\u6CA1\u6709\u6E38\u620F\u670D\u52A1\u5668\u3002",
        "This server runs a newer version of the game. Reload the page to update.": "\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u6E38\u620F\u7248\u672C\u66F4\u65B0\u3002\u8BF7\u91CD\u65B0\u52A0\u8F7D\u9875\u9762\u6765\u66F4\u65B0\u3002",
        "This server runs an older version of the game. Whoever runs it has to update it first.": "\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u6E38\u620F\u7248\u672C\u8F83\u65E7\uFF0C\u9700\u8981\u5F00\u670D\u52A1\u5668\u7684\u4EBA\u5148\u66F4\u65B0\u3002",
        "That did not work.": "\u6CA1\u6709\u6210\u529F\u3002",
        "That did not work. Try again in a moment.": "\u6CA1\u6709\u6210\u529F\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002",
        "Could not open a connection.": "\u65E0\u6CD5\u5EFA\u7ACB\u8FDE\u63A5\u3002",
        "The server did not answer in time.": "\u670D\u52A1\u5668\u6CA1\u6709\u53CA\u65F6\u54CD\u5E94\u3002",
        "The server did not answer.": "\u670D\u52A1\u5668\u6CA1\u6709\u54CD\u5E94\u3002",
        "The server closed the connection. Try again in a moment.": "\u670D\u52A1\u5668\u65AD\u5F00\u4E86\u8FDE\u63A5\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002",
        "Connected again": "\u5DF2\u91CD\u65B0\u8FDE\u63A5",
        "You need to sign in again.": "\u4F60\u9700\u8981\u91CD\u65B0\u767B\u5F55\u3002",
        "The server needs you to sign in again.": "\u670D\u52A1\u5668\u9700\u8981\u4F60\u91CD\u65B0\u767B\u5F55\u3002",
        "{world} has a new password.": "{world}\u6362\u4E86\u65B0\u5BC6\u7801\u3002",
        "Not connected right now.": "\u73B0\u5728\u6CA1\u6709\u8FDE\u63A5\u3002",
        "Not connected right now: that was not sent.": "\u73B0\u5728\u6CA1\u6709\u8FDE\u63A5\uFF0C\u521A\u624D\u7684\u5185\u5BB9\u6CA1\u6709\u53D1\u51FA\u53BB\u3002",
        // --- what a server answers on the title screen ---
        "Not found": "\u6CA1\u6709\u627E\u5230",
        "Too many requests. Wait a few seconds.": "\u8BF7\u6C42\u592A\u9891\u7E41\u4E86\uFF0C\u8BF7\u7B49\u51E0\u79D2\u3002",
        "Sign in again.": "\u8BF7\u91CD\u65B0\u767B\u5F55\u3002",
        "Choose a password for your new account.": "\u7ED9\u4F60\u7684\u65B0\u8D26\u53F7\u8BBE\u4E2A\u5BC6\u7801\u3002",
        "Too many wrong passwords. Try again in {time}.": "\u5BC6\u7801\u9519\u8BEF\u6B21\u6570\u592A\u591A\uFF0C\u8BF7{time}\u540E\u518D\u8BD5\u3002",
        "Wrong password. {n} try left.": "\u5BC6\u7801\u9519\u8BEF\uFF0C\u8FD8\u53EF\u4EE5\u8BD5{n}\u6B21\u3002",
        "Wrong password. {n} tries left.": "\u5BC6\u7801\u9519\u8BEF\uFF0C\u8FD8\u53EF\u4EE5\u8BD5{n}\u6B21\u3002",
        "Wrong password. This name is locked here for a while.": "\u5BC6\u7801\u9519\u8BEF\uFF0C\u8FD9\u4E2A\u540D\u5B57\u6682\u65F6\u9501\u5B9A\u3002",
        "Wrong password.": "\u5BC6\u7801\u9519\u8BEF\u3002",
        "New accounts can't be made from your network right now.": "\u4F60\u7684\u7F51\u7EDC\u73B0\u5728\u4E0D\u80FD\u521B\u5EFA\u65B0\u8D26\u53F7\u3002",
        "Too many new accounts from your network. Try again in a few minutes.": "\u4F60\u7684\u7F51\u7EDC\u521B\u5EFA\u7684\u65B0\u8D26\u53F7\u592A\u591A\u4E86\uFF0C\u8BF7\u8FC7\u51E0\u5206\u949F\u518D\u8BD5\u3002",
        "Someone else just took that name. Pick another one.": "\u8FD9\u4E2A\u540D\u5B57\u521A\u521A\u88AB\u522B\u4EBA\u7528\u4E86\uFF0C\u8BF7\u6362\u4E00\u4E2A\u3002",
        "That world is not here any more.": "\u90A3\u4E2A\u4E16\u754C\u5DF2\u7ECF\u4E0D\u5728\u4E86\u3002",
        "{world} needs a password.": "{world}\u9700\u8981\u5BC6\u7801\u3002",
        "That is not the password for this world.": "\u8FD9\u4E0D\u662F\u8FD9\u4E2A\u4E16\u754C\u7684\u5BC6\u7801\u3002",
        "That world just changed. Try again.": "\u90A3\u4E2A\u4E16\u754C\u521A\u521A\u6709\u53D8\u52A8\uFF0C\u8BF7\u518D\u8BD5\u4E00\u6B21\u3002",
        "Too many worlds are being played right now. Join one that has players, or try again later.": "\u73B0\u5728\u540C\u65F6\u5F00\u7740\u7684\u4E16\u754C\u592A\u591A\u4E86\u3002\u8BF7\u52A0\u5165\u4E00\u4E2A\u6709\u4EBA\u7684\u4E16\u754C\uFF0C\u6216\u8005\u665A\u70B9\u518D\u6765\u3002",
        "That took too long. Join again.": "\u7B49\u592A\u4E45\u4E86\uFF0C\u8BF7\u91CD\u65B0\u52A0\u5165\u3002",
        "Only the admins of this server can make worlds.": "\u53EA\u6709\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u7BA1\u7406\u5458\u624D\u80FD\u521B\u5EFA\u4E16\u754C\u3002",
        "You already have {worlds} here, the most one player can have. Delete one first.": "\u4F60\u5728\u8FD9\u91CC\u5DF2\u7ECF\u6709{worlds}\u4E86\uFF0C\u8FD9\u662F\u6BCF\u4E2A\u4EBA\u7684\u4E0A\u9650\u3002\u8BF7\u5148\u5220\u9664\u4E00\u4E2A\u3002",
        "You already have {worlds} here. Delete one first.": "\u4F60\u5728\u8FD9\u91CC\u5DF2\u7ECF\u6709{worlds}\u4E86\u3002\u8BF7\u5148\u5220\u9664\u4E00\u4E2A\u3002",
        "You have made a lot of worlds this week. Try again in a few days.": "\u4F60\u8FD9\u5468\u521B\u5EFA\u7684\u4E16\u754C\u592A\u591A\u4E86\uFF0C\u8BF7\u8FC7\u51E0\u5929\u518D\u8BD5\u3002",
        "Many worlds were made from your network this week. Try again in a few days.": "\u4F60\u7684\u7F51\u7EDC\u8FD9\u5468\u521B\u5EFA\u7684\u4E16\u754C\u592A\u591A\u4E86\uFF0C\u8BF7\u8FC7\u51E0\u5929\u518D\u8BD5\u3002",
        "This server has no room for more worlds right now.": "\u8FD9\u4E2A\u670D\u52A1\u5668\u73B0\u5728\u653E\u4E0D\u4E0B\u66F4\u591A\u4E16\u754C\u4E86\u3002",
        "There is already a world called {name} here. Pick another name.": "\u8FD9\u91CC\u5DF2\u7ECF\u6709\u53EB{name}\u7684\u4E16\u754C\u4E86\uFF0C\u8BF7\u6362\u4E2A\u540D\u79F0\u3002",
        "Only the player who made this world can do that.": "\u53EA\u6709\u8FD9\u4E2A\u4E16\u754C\u7684\u521B\u5EFA\u8005\u624D\u80FD\u8FD9\u6837\u505A\u3002",
        "Players: 1 to {n}.": "\u4EBA\u6570\uFF1A1\u5230{n}\u3002",
        "That world can't be brought back any more.": "\u90A3\u4E2A\u4E16\u754C\u5DF2\u7ECF\u65E0\u6CD5\u6062\u590D\u4E86\u3002",
        "{world} was deleted by {name}.": "{world}\u88AB{name}\u5220\u9664\u4E86\u3002",
        "This world was deleted.": "\u8FD9\u4E2A\u4E16\u754C\u5DF2\u88AB\u5220\u9664\u3002",
        "The server can't answer right now. Its free daily allowance may be used up: it starts again at midnight UTC.": "\u670D\u52A1\u5668\u73B0\u5728\u65E0\u6CD5\u54CD\u5E94\uFF0C\u53EF\u80FD\u662F\u4ECA\u5929\u7684\u514D\u8D39\u989D\u5EA6\u7528\u5B8C\u4E86\u3002\u989D\u5EA6\u4F1A\u5728\u4E16\u754C\u6807\u51C6\u65F6\u95F4\u96F6\u70B9\u6062\u590D\u3002",
        "The server could not do that. Try again in a moment.": "\u670D\u52A1\u5668\u6CA1\u80FD\u5B8C\u6210\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002",
        "The server is busy. Try again in a moment.": "\u670D\u52A1\u5668\u6B63\u5FD9\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002",
        "The game has been updated. Reload the page to join.": "\u6E38\u620F\u5DF2\u66F4\u65B0\u3002\u8BF7\u91CD\u65B0\u52A0\u8F7D\u9875\u9762\u518D\u52A0\u5165\u3002",
        "This world can't be opened right now. The other worlds are fine.": "\u8FD9\u4E2A\u4E16\u754C\u73B0\u5728\u6253\u4E0D\u5F00\uFF0C\u5176\u4ED6\u4E16\u754C\u4E0D\u53D7\u5F71\u54CD\u3002",
        "This world can't be opened right now. Try again later, or pick another one.": "\u8FD9\u4E2A\u4E16\u754C\u73B0\u5728\u6253\u4E0D\u5F00\u3002\u8BF7\u7A0D\u540E\u518D\u8BD5\uFF0C\u6216\u8005\u6362\u4E00\u4E2A\u4E16\u754C\u3002",
        // --- names and passwords ---
        "Give the world a name.": "\u7ED9\u4E16\u754C\u8D77\u4E2A\u540D\u79F0\u3002",
        "A world name needs at least one letter or number.": "\u4E16\u754C\u540D\u79F0\u91CC\u81F3\u5C11\u8981\u6709\u4E00\u4E2A\u6587\u5B57\u6216\u6570\u5B57\u3002",
        "That name is too long ({n} letters at most).": "\u540D\u5B57\u592A\u957F\u4E86\uFF0C\u6700\u591A{n}\u4E2A\u5B57\u7B26\u3002",
        "Names can use letters, numbers, _ and - (no spaces).": "\u540D\u5B57\u53EF\u4EE5\u7528\u6587\u5B57\u3001\u6570\u5B57\u3001_ \u548C -\uFF0C\u4E0D\u80FD\u6709\u7A7A\u683C\u3002",
        "That name is too short.": "\u540D\u5B57\u592A\u77ED\u4E86\u3002",
        "A name needs at least one letter or number.": "\u540D\u5B57\u91CC\u81F3\u5C11\u8981\u6709\u4E00\u4E2A\u6587\u5B57\u6216\u6570\u5B57\u3002",
        "That name is reserved. Pick another one.": "\u8FD9\u4E2A\u540D\u5B57\u4E0D\u80FD\u7528\uFF0C\u8BF7\u6362\u4E00\u4E2A\u3002",
        "That name can't be used.": "\u8FD9\u4E2A\u540D\u5B57\u4E0D\u80FD\u7528\u3002",
        "Use at least {n} characters for the password.": "\u5BC6\u7801\u81F3\u5C11\u8981{n}\u4E2A\u5B57\u7B26\u3002",
        "That password is too long ({n} characters at most).": "\u5BC6\u7801\u592A\u957F\u4E86\uFF0C\u6700\u591A{n}\u4E2A\u5B57\u7B26\u3002",
        "That password can't be used.": "\u8FD9\u4E2A\u5BC6\u7801\u4E0D\u80FD\u7528\u3002",
        // --- private boxes in a world ---
        "Admin password": "\u7BA1\u7406\u5458\u5BC6\u7801",
        "It makes you an admin of the whole server. Its owner has it. Nothing is shown in the chat.": "\u8F93\u5165\u540E\u4F60\u4F1A\u6210\u4E3A\u6574\u4E2A\u670D\u52A1\u5668\u7684\u7BA1\u7406\u5458\u3002\u5BC6\u7801\u5728\u670D\u52A1\u5668\u4E3B\u4EBA\u90A3\u91CC\u3002\u804A\u5929\u91CC\u4E0D\u4F1A\u663E\u793A\u4EFB\u4F55\u5185\u5BB9\u3002",
        "Become Admin": "\u6210\u4E3A\u7BA1\u7406\u5458",
        "Cancel": "\u53D6\u6D88",
        "Choose a new password": "\u8BBE\u7F6E\u65B0\u5BC6\u7801",
        "Change password": "\u4FEE\u6539\u5BC6\u7801",
        "You signed in with a temporary password. Pick your own now.": "\u4F60\u7528\u7684\u662F\u4E34\u65F6\u5BC6\u7801\u3002\u73B0\u5728\u8BBE\u4E00\u4E2A\u81EA\u5DF1\u7684\u5BC6\u7801\u5427\u3002",
        "For {name} on this server. Other devices will have to sign in again.": "\u4FEE\u6539{name}\u5728\u8FD9\u4E2A\u670D\u52A1\u5668\u4E0A\u7684\u5BC6\u7801\u3002\u5176\u4ED6\u8BBE\u5907\u9700\u8981\u91CD\u65B0\u767B\u5F55\u3002",
        "Later": "\u4EE5\u540E\u518D\u8BF4",
        "Temporary password": "\u4E34\u65F6\u5BC6\u7801",
        "Current password": "\u5F53\u524D\u5BC6\u7801",
        "Too many tries. Wait {time}.": "\u5C1D\u8BD5\u6B21\u6570\u592A\u591A\uFF0C\u8BF7\u7B49{time}\u3002",
        "Too many tries. Wait a few seconds.": "\u5C1D\u8BD5\u6B21\u6570\u592A\u591A\uFF0C\u8BF7\u7B49\u51E0\u79D2\u3002",
        "The current password is wrong.": "\u5F53\u524D\u5BC6\u7801\u4E0D\u5BF9\u3002",
        "Password changed. Other devices have to sign in again.": "\u5BC6\u7801\u5DF2\u4FEE\u6539\u3002\u5176\u4ED6\u8BBE\u5907\u9700\u8981\u91CD\u65B0\u767B\u5F55\u3002",
        "This server has no admin password set.": "\u8FD9\u4E2A\u670D\u52A1\u5668\u6CA1\u6709\u8BBE\u7F6E\u7BA1\u7406\u5458\u5BC6\u7801\u3002",
        "You are now an admin of this server, in every world. /help shows the new commands; /logout ends it.": "\u4F60\u73B0\u5728\u662F\u8FD9\u4E2A\u670D\u52A1\u5668\u6240\u6709\u4E16\u754C\u7684\u7BA1\u7406\u5458\u3002/help \u53EF\u4EE5\u67E5\u770B\u65B0\u547D\u4EE4\uFF0C/logout \u53EF\u4EE5\u9000\u51FA\u7BA1\u7406\u5458\u3002",
        "You are already an admin of this server.": "\u4F60\u5DF2\u7ECF\u662F\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u7BA1\u7406\u5458\u4E86\u3002",
        // --- chat ---
        "Say something, or / for commands": "\u8BF4\u70B9\u4EC0\u4E48\uFF0C\u6216\u8F93\u5165 / \u4F7F\u7528\u547D\u4EE4",
        "Chat message": "\u804A\u5929\u5185\u5BB9",
        "Send": "\u53D1\u9001",
        "Close chat": "\u5173\u95ED\u804A\u5929",
        "Commands": "\u547D\u4EE4",
        "Suggestions": "\u5EFA\u8BAE",
        "{name} \u2192 you": "{name} \u2192 \u4F60",
        "you \u2192 {name}": "\u4F60 \u2192 {name}",
        "[{name}] {text}": "[{name}] {text}",
        "{name} joined the game": "{name}\u52A0\u5165\u4E86\u6E38\u620F",
        "{name} left the game": "{name}\u79BB\u5F00\u4E86\u6E38\u620F",
        "Everyone slept. Good morning!": "\u5927\u5BB6\u90FD\u7761\u4E86\u4E00\u89C9\u3002\u65E9\u4E0A\u597D\uFF01",
        "This world is now called {name}": "\u8FD9\u4E2A\u4E16\u754C\u73B0\u5728\u53EB{name}",
        "Slow down a little.": "\u6162\u4E00\u70B9\u3002",
        "Too many messages. Wait a moment.": "\u53D1\u8A00\u592A\u9891\u7E41\u4E86\uFF0C\u8BF7\u7B49\u4E00\u4F1A\u513F\u3002",
        "You are muted for another {time}.": "\u4F60\u88AB\u7981\u8A00\u4E86\uFF0C\u8FD8\u5269{time}\u3002",
        "This world is full: it can't remember any more changed blocks. You can still change what players have built or dug here before.": "\u8FD9\u4E2A\u4E16\u754C\u5DF2\u6EE1\uFF0C\u8BB0\u4E0D\u4E0B\u66F4\u591A\u6539\u52A8\u7684\u65B9\u5757\u4E86\u3002\u73A9\u5BB6\u4E4B\u524D\u5EFA\u9020\u6216\u6316\u8FC7\u7684\u5730\u65B9\u4ECD\u7136\u53EF\u4EE5\u6539\u52A8\u3002",
        // --- why somebody has to go ---
        "You did nothing for {time}, so you left the world. Everything is saved.": "\u4F60\u6709{time}\u6CA1\u6709\u64CD\u4F5C\uFF0C\u5DF2\u79BB\u5F00\u8FD9\u4E2A\u4E16\u754C\u3002\u6240\u6709\u5185\u5BB9\u90FD\u5DF2\u4FDD\u5B58\u3002",
        "Too many connections from your network.": "\u4F60\u7684\u7F51\u7EDC\u8FDE\u63A5\u6570\u592A\u591A\u4E86\u3002",
        "You are banned from this world.": "\u4F60\u88AB\u7981\u6B62\u8FDB\u5165\u8FD9\u4E2A\u4E16\u754C\u3002",
        "You are banned from this world: {reason}": "\u4F60\u88AB\u7981\u6B62\u8FDB\u5165\u8FD9\u4E2A\u4E16\u754C\uFF1A{reason}",
        "You are banned from this server.": "\u4F60\u88AB\u7981\u6B62\u8FDB\u5165\u8FD9\u4E2A\u670D\u52A1\u5668\u3002",
        "You are banned from this server: {reason}": "\u4F60\u88AB\u7981\u6B62\u8FDB\u5165\u8FD9\u4E2A\u670D\u52A1\u5668\uFF1A{reason}",
        "You were kicked. You can come back in {n} seconds.": "\u4F60\u88AB\u8E22\u51FA\u4E86\u3002{n}\u79D2\u540E\u53EF\u4EE5\u56DE\u6765\u3002",
        "New players can't join from your network right now.": "\u4F60\u7684\u7F51\u7EDC\u73B0\u5728\u4E0D\u80FD\u52A0\u5165\u65B0\u73A9\u5BB6\u3002",
        "{name} is playing on another device.": "{name}\u6B63\u5728\u53E6\u4E00\u53F0\u8BBE\u5907\u4E0A\u73A9\u3002",
        "You joined from another device, so this one was signed out.": "\u4F60\u5728\u53E6\u4E00\u53F0\u8BBE\u5907\u4E0A\u52A0\u5165\u4E86\uFF0C\u6240\u4EE5\u8FD9\u53F0\u8BBE\u5907\u5DF2\u9000\u51FA\u3002",
        "This world is full ({n} players).": "\u8FD9\u4E2A\u4E16\u754C\u5DF2\u6EE1\uFF08{n}\u4EBA\uFF09\u3002",
        "Your game sent far too much at once.": "\u4F60\u7684\u6E38\u620F\u4E00\u6B21\u53D1\u9001\u7684\u5185\u5BB9\u592A\u591A\u4E86\u3002",
        "You were kicked by {name}.": "\u4F60\u88AB{name}\u8E22\u51FA\u4E86\u3002",
        "You were kicked by {name}: {reason}": "\u4F60\u88AB{name}\u8E22\u51FA\u4E86\uFF1A{reason}",
        "You were banned from this world by {name}.": "{name}\u7981\u6B62\u4F60\u8FDB\u5165\u8FD9\u4E2A\u4E16\u754C\u3002",
        "You were banned from this world by {name}: {reason}": "{name}\u7981\u6B62\u4F60\u8FDB\u5165\u8FD9\u4E2A\u4E16\u754C\uFF1A{reason}",
        "You were banned from this server by {name}.": "{name}\u7981\u6B62\u4F60\u8FDB\u5165\u8FD9\u4E2A\u670D\u52A1\u5668\u3002",
        "You were banned from this server by {name}: {reason}": "{name}\u7981\u6B62\u4F60\u8FDB\u5165\u8FD9\u4E2A\u670D\u52A1\u5668\uFF1A{reason}",
        "{name} was kicked by {admin}": "{name}\u88AB{admin}\u8E22\u51FA\u4E86",
        "{name} was banned by {admin}": "{name}\u88AB{admin}\u5C01\u7981\u4E86",
        // --- the list of commands ---
        "Find a command": "\u67E5\u627E\u547D\u4EE4",
        "No command like that.": "\u6CA1\u6709\u8FD9\u6837\u7684\u547D\u4EE4\u3002",
        "Admin": "\u7BA1\u7406\u5458",
        "On a server there are more: friends, teleport requests, land claims and warps.": "\u5728\u670D\u52A1\u5668\u4E0A\u8FD8\u6709\u66F4\u591A\u547D\u4EE4\uFF1A\u597D\u53CB\u3001\u4F20\u9001\u8BF7\u6C42\u3001\u9886\u5730\u548C\u4F20\u9001\u70B9\u3002",
        "You are an admin of this server.": "\u4F60\u662F\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u7BA1\u7406\u5458\u3002",
        "You moderate this world.": "\u4F60\u662F\u8FD9\u4E2A\u4E16\u754C\u7684\u7BA1\u7406\u5458\u3002",
        "Server owners: /login opens a box for the admin password.": "\u670D\u52A1\u5668\u4E3B\u4EBA\uFF1A\u8F93\u5165 /login \u53EF\u4EE5\u6253\u5F00\u7BA1\u7406\u5458\u5BC6\u7801\u6846\u3002",
        "Travel": "\u4F20\u9001",
        "Friends": "\u597D\u53CB",
        "Your land": "\u4F60\u7684\u9886\u5730",
        "Worlds": "\u4E16\u754C",
        "Info": "\u4FE1\u606F",
        "This world": "\u5F53\u524D\u4E16\u754C",
        "Players": "\u73A9\u5BB6",
        "Moderation": "\u7BA1\u7406",
        "player": "\u73A9\u5BB6",
        "player | x y z": "\u73A9\u5BB6 | x y z",
        "name": "\u540D\u79F0",
        "message": "\u5185\u5BB9",
        "radius": "\u534A\u5F84",
        "command": "\u547D\u4EE4",
        "item": "\u7269\u54C1",
        "count": "\u6570\u91CF",
        "seconds": "\u79D2\u6570",
        "minutes": "\u5206\u949F\u6570",
        "reason": "\u539F\u56E0",
        "day##time": "\u767D\u5929",
        "noon##time": "\u6B63\u5348",
        "sunset##time": "\u65E5\u843D",
        "night##time": "\u591C\u665A",
        "midnight##time": "\u5348\u591C",
        "clear##weather": "\u6674\u5929",
        "rain##weather": "\u96E8\u5929",
        "thunder##weather": "\u96F7\u96E8",
        "Go to your home (set it with /sethome).": "\u56DE\u5230\u4F60\u7684\u5BB6\uFF08\u7528 /sethome \u8BBE\u7F6E\uFF09\u3002",
        "Make where you stand your home.": "\u628A\u4F60\u7AD9\u7684\u5730\u65B9\u8BBE\u4E3A\u5BB6\u3002",
        "Go to the world spawn.": "\u53BB\u4E16\u754C\u51FA\u751F\u70B9\u3002",
        "Go back to where you died or teleported from.": "\u56DE\u5230\u4F60\u6B7B\u4EA1\u6216\u4F20\u9001\u4E4B\u524D\u7684\u5730\u65B9\u3002",
        "Ask to teleport to a player. They have a minute to answer.": "\u8BF7\u6C42\u4F20\u9001\u5230\u4E00\u540D\u73A9\u5BB6\u8EAB\u8FB9\u3002\u5BF9\u65B9\u6709\u4E00\u5206\u949F\u65F6\u95F4\u56DE\u7B54\u3002",
        "Say yes to a teleport request.": "\u540C\u610F\u4F20\u9001\u8BF7\u6C42\u3002",
        "Say no to a teleport request.": "\u62D2\u7EDD\u4F20\u9001\u8BF7\u6C42\u3002",
        "Go to a public place set up for everyone.": "\u53BB\u4E00\u4E2A\u5927\u5BB6\u90FD\u80FD\u7528\u7684\u4F20\u9001\u70B9\u3002",
        "List the public places.": "\u5217\u51FA\u6240\u6709\u4F20\u9001\u70B9\u3002",
        "Whisper to one player.": "\u548C\u4E00\u540D\u73A9\u5BB6\u79C1\u804A\u3002",
        "Answer the last whisper.": "\u56DE\u590D\u4E0A\u4E00\u6761\u79C1\u804A\u3002",
        "Who is online, or more about one player.": "\u770B\u770B\u8C01\u5728\u7EBF\uFF0C\u6216\u67E5\u770B\u4E00\u540D\u73A9\u5BB6\u7684\u60C5\u51B5\u3002",
        "Protect the land around you: only you and people you trust can build, open chests or blow things up there.": "\u628A\u4F60\u5468\u56F4\u7684\u571F\u5730\u8BBE\u4E3A\u9886\u5730\uFF1A\u53EA\u6709\u4F60\u548C\u4F60\u4FE1\u4EFB\u7684\u4EBA\u80FD\u5728\u90A3\u91CC\u5EFA\u9020\u3001\u6253\u5F00\u7BB1\u5B50\u6216\u5F15\u7206\u4E1C\u897F\u3002",
        "Give up the claim you are standing in.": "\u653E\u5F03\u4F60\u6240\u5728\u7684\u8FD9\u5757\u9886\u5730\u3002",
        "Let a friend build on all your land.": "\u5141\u8BB8\u597D\u53CB\u5728\u4F60\u7684\u6240\u6709\u9886\u5730\u4E0A\u5EFA\u9020\u3002",
        "Stop a player building on your land.": "\u4E0D\u518D\u5141\u8BB8\u4E00\u540D\u73A9\u5BB6\u5728\u4F60\u7684\u9886\u5730\u4E0A\u5EFA\u9020\u3002",
        "Your land, who you trust, and whose land this is.": "\u67E5\u770B\u4F60\u7684\u9886\u5730\u3001\u4F60\u4FE1\u4EFB\u7684\u4EBA\uFF0C\u4EE5\u53CA\u8FD9\u91CC\u662F\u8C01\u7684\u9886\u5730\u3002",
        "Save, leave this world and go to the list of worlds.": "\u4FDD\u5B58\u5E76\u79BB\u5F00\u8FD9\u4E2A\u4E16\u754C\uFF0C\u56DE\u5230\u4E16\u754C\u5217\u8868\u3002",
        "Copy a link that brings friends straight to this world.": "\u590D\u5236\u4E00\u4E2A\u94FE\u63A5\uFF0C\u597D\u53CB\u6253\u5F00\u5C31\u80FD\u76F4\u63A5\u8FDB\u5165\u8FD9\u4E2A\u4E16\u754C\u3002",
        "Change your password for this server (a private box opens).": "\u4FEE\u6539\u4F60\u5728\u8FD9\u4E2A\u670D\u52A1\u5668\u4E0A\u7684\u5BC6\u7801\uFF08\u4F1A\u6253\u5F00\u4E00\u4E2A\u79C1\u5BC6\u8F93\u5165\u6846\uFF09\u3002",
        "Become an admin of the whole server with its owner's password (a private box opens).": "\u7528\u670D\u52A1\u5668\u4E3B\u4EBA\u7684\u5BC6\u7801\u6210\u4E3A\u6574\u4E2A\u670D\u52A1\u5668\u7684\u7BA1\u7406\u5458\uFF08\u4F1A\u6253\u5F00\u4E00\u4E2A\u79C1\u5BC6\u8F93\u5165\u6846\uFF09\u3002",
        "Stop being an admin of the server.": "\u4E0D\u518D\u5F53\u670D\u52A1\u5668\u7BA1\u7406\u5458\u3002",
        "Show the commands you can use, or how to use one.": "\u663E\u793A\u4F60\u80FD\u7528\u7684\u547D\u4EE4\uFF0C\u6216\u67D0\u4E2A\u547D\u4EE4\u7684\u7528\u6CD5\u3002",
        "How fast the server answers you.": "\u770B\u770B\u670D\u52A1\u5668\u54CD\u5E94\u6709\u591A\u5FEB\u3002",
        "How fast the server answers (there is none in single player).": "\u770B\u770B\u670D\u52A1\u5668\u54CD\u5E94\u6709\u591A\u5FEB\uFF08\u5355\u4EBA\u6E38\u620F\u6CA1\u6709\u670D\u52A1\u5668\uFF09\u3002",
        "Show the world seed.": "\u663E\u793A\u4E16\u754C\u79CD\u5B50\u3002",
        "Set the time of day.": "\u8BBE\u7F6E\u4E00\u5929\u4E2D\u7684\u65F6\u95F4\u3002",
        "Change the weather.": "\u6539\u53D8\u5929\u6C14\u3002",
        "Make where you stand the world spawn.": "\u628A\u4F60\u7AD9\u7684\u5730\u65B9\u8BBE\u4E3A\u4E16\u754C\u51FA\u751F\u70B9\u3002",
        "Make where you stand a public place for /warp.": "\u628A\u4F60\u7AD9\u7684\u5730\u65B9\u8BBE\u4E3A /warp \u80FD\u53BB\u7684\u4F20\u9001\u70B9\u3002",
        "Remove a public place.": "\u79FB\u9664\u4E00\u4E2A\u4F20\u9001\u70B9\u3002",
        "Teleport to a player or to coordinates, or move someone (~ means from where they are).": "\u4F20\u9001\u5230\u73A9\u5BB6\u8EAB\u8FB9\u6216\u67D0\u4E2A\u5750\u6807\uFF0C\u4E5F\u53EF\u4EE5\u4F20\u9001\u522B\u4EBA\uFF08~ \u8868\u793A\u4ECE\u6240\u5728\u4F4D\u7F6E\u7B97\u8D77\uFF09\u3002",
        "Teleport to coordinates (~ means from where you are).": "\u4F20\u9001\u5230\u67D0\u4E2A\u5750\u6807\uFF08~ \u8868\u793A\u4ECE\u4F60\u7684\u4F4D\u7F6E\u7B97\u8D77\uFF09\u3002",
        "Bring a player to you.": "\u628A\u4E00\u540D\u73A9\u5BB6\u4F20\u9001\u5230\u4F60\u8EAB\u8FB9\u3002",
        "Switch a game mode.": "\u5207\u6362\u6E38\u620F\u6A21\u5F0F\u3002",
        "Give items by name.": "\u6309\u540D\u79F0\u7ED9\u4E88\u7269\u54C1\u3002",
        "Refill health and hunger.": "\u8865\u6EE1\u751F\u547D\u503C\u548C\u9965\u997F\u503C\u3002",
        "Announce something to everyone.": "\u5411\u6240\u6709\u4EBA\u53D1\u5E03\u516C\u544A\u3002",
        "Disconnect a player. They can come back after a minute.": "\u8E22\u51FA\u4E00\u540D\u73A9\u5BB6\u3002\u5BF9\u65B9\u4E00\u5206\u949F\u540E\u53EF\u4EE5\u56DE\u6765\u3002",
        "Keep a player out of this world until /unban.": "\u7981\u6B62\u4E00\u540D\u73A9\u5BB6\u8FDB\u5165\u8FD9\u4E2A\u4E16\u754C\uFF0C\u76F4\u5230\u7528 /unban \u89E3\u9664\u3002",
        "Let a banned player back in.": "\u8BA9\u88AB\u5C01\u7981\u7684\u73A9\u5BB6\u56DE\u6765\u3002",
        "List who is banned.": "\u5217\u51FA\u88AB\u5C01\u7981\u7684\u73A9\u5BB6\u3002",
        "Stop a player chatting (10 minutes unless you say how long).": "\u7981\u6B62\u4E00\u540D\u73A9\u5BB6\u804A\u5929\uFF08\u4E0D\u5199\u65F6\u957F\u5C31\u662F10\u5206\u949F\uFF09\u3002",
        "Let a player chat again.": "\u8BA9\u4E00\u540D\u73A9\u5BB6\u91CD\u65B0\u53EF\u4EE5\u804A\u5929\u3002",
        "Give a player who forgot their password a temporary one.": "\u7ED9\u5FD8\u8BB0\u5BC6\u7801\u7684\u73A9\u5BB6\u4E00\u4E2A\u4E34\u65F6\u5BC6\u7801\u3002",
        "Make a player a moderator of this world until they leave.": "\u8BA9\u4E00\u540D\u73A9\u5BB6\u6210\u4E3A\u8FD9\u4E2A\u4E16\u754C\u7684\u7BA1\u7406\u5458\uFF0C\u76F4\u5230\u5BF9\u65B9\u79BB\u5F00\u3002",
        "Take that away again.": "\u53D6\u6D88\u5BF9\u65B9\u7684\u7BA1\u7406\u5458\u8EAB\u4EFD\u3002",
        "Keep an account out of every world on this server.": "\u7981\u6B62\u4E00\u4E2A\u8D26\u53F7\u8FDB\u5165\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u6240\u6709\u4E16\u754C\u3002",
        "Let an account back onto the server.": "\u5141\u8BB8\u4E00\u4E2A\u8D26\u53F7\u91CD\u65B0\u8FDB\u5165\u8FD9\u4E2A\u670D\u52A1\u5668\u3002",
        // --- answers to commands ---
        "Unknown command /{name}. Type /help for the list.": "\u6CA1\u6709 /{name} \u8FD9\u4E2A\u547D\u4EE4\u3002\u8F93\u5165 /help \u67E5\u770B\u5217\u8868\u3002",
        "/{name} only works on a server.": "/{name} \u53EA\u80FD\u5728\u670D\u52A1\u5668\u4E0A\u7528\u3002",
        "/{name} is an admin command. Type /help for yours.": "/{name} \u662F\u7BA1\u7406\u5458\u547D\u4EE4\u3002\u8F93\u5165 /help \u67E5\u770B\u4F60\u80FD\u7528\u7684\u547D\u4EE4\u3002",
        "Only moderators can teleport straight away. Ask with /tpa and a player's name.": "\u53EA\u6709\u7BA1\u7406\u5458\u53EF\u4EE5\u76F4\u63A5\u4F20\u9001\u3002\u7528 /tpa \u52A0\u73A9\u5BB6\u540D\u5B57\u6765\u8BF7\u6C42\u3002",
        "Usage: {usage}": "\u7528\u6CD5\uFF1A{usage}",
        "Commands:": "\u547D\u4EE4\uFF1A",
        "Commands (you can moderate here):": "\u547D\u4EE4\uFF08\u4F60\u662F\u8FD9\u91CC\u7684\u7BA1\u7406\u5458\uFF09\uFF1A",
        "{usage}: {help}": "{usage}\uFF1A{help}",
        "{usage}: {help} (also {list})": "{usage}\uFF1A{help}\uFF08\u4E5F\u53EF\u4EE5\u7528{list}\uFF09",
        "{usage}: {help} [admin]": "{usage}\uFF1A{help}\uFF3B\u7BA1\u7406\u5458\uFF3D",
        "Nether": "\u4E0B\u754C",
        "Overworld": "\u4E3B\u4E16\u754C",
        "{x}, {y}, {z} ({dim})": "{x}, {y}, {z}\uFF08{dim}\uFF09",
        "{name} ({dim})": "{name}\uFF08{dim}\uFF09",
        "Try again in a moment.": "\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002",
        "You have no home yet. Stand somewhere and type /sethome. Sending you to spawn.": "\u4F60\u8FD8\u6CA1\u6709\u5BB6\u3002\u7AD9\u5728\u60F3\u8981\u7684\u5730\u65B9\u8F93\u5165 /sethome\u3002\u73B0\u5728\u9001\u4F60\u53BB\u51FA\u751F\u70B9\u3002",
        "You have no home yet. Type /sethome where you want it. Going to spawn.": "\u4F60\u8FD8\u6CA1\u6709\u5BB6\u3002\u5728\u60F3\u8981\u7684\u5730\u65B9\u8F93\u5165 /sethome\u3002\u73B0\u5728\u53BB\u51FA\u751F\u70B9\u3002",
        "Welcome home.": "\u6B22\u8FCE\u56DE\u5BB6\u3002",
        "Home set. Use /home to come back.": "\u5BB6\u5DF2\u8BBE\u597D\u3002\u8F93\u5165 /home \u5C31\u80FD\u56DE\u6765\u3002",
        "Home set at {place}. Use /home to come back.": "\u5BB6\u5DF2\u8BBE\u5728{place}\u3002\u8F93\u5165 /home \u5C31\u80FD\u56DE\u6765\u3002",
        "Teleported to spawn.": "\u5DF2\u4F20\u9001\u5230\u51FA\u751F\u70B9\u3002",
        "Teleported to {place}.": "\u5DF2\u4F20\u9001\u5230{place}\u3002",
        "Teleported {name} to {place}.": "\u5DF2\u628A{name}\u4F20\u9001\u5230{place}\u3002",
        "{name} teleported you to {place}.": "{name}\u628A\u4F60\u4F20\u9001\u5230\u4E86{place}\u3002",
        "Nowhere to go back to yet.": "\u8FD8\u6CA1\u6709\u53EF\u4EE5\u8FD4\u56DE\u7684\u5730\u65B9\u3002",
        "Back where you were.": "\u5DF2\u56DE\u5230\u539F\u6765\u7684\u5730\u65B9\u3002",
        "You are already here.": "\u4F60\u5DF2\u7ECF\u5728\u8FD9\u91CC\u4E86\u3002",
        "You already asked {name}. Wait for an answer.": "\u4F60\u5DF2\u7ECF\u95EE\u8FC7{name}\u4E86\uFF0C\u8BF7\u7B49\u5BF9\u65B9\u56DE\u7B54\u3002",
        "{name} has too many requests right now.": "{name}\u73B0\u5728\u6536\u5230\u7684\u8BF7\u6C42\u592A\u591A\u4E86\u3002",
        "Asked {name}. They have a minute to answer.": "\u5DF2\u5411{name}\u53D1\u51FA\u8BF7\u6C42\uFF0C\u5BF9\u65B9\u6709\u4E00\u5206\u949F\u65F6\u95F4\u56DE\u7B54\u3002",
        "{name} wants to teleport to you": "{name}\u60F3\u4F20\u9001\u5230\u4F60\u8EAB\u8FB9",
        "{name} wants to teleport to you. Type /tpaccept or /tpdeny.": "{name}\u60F3\u4F20\u9001\u5230\u4F60\u8EAB\u8FB9\u3002\u8F93\u5165 /tpaccept \u540C\u610F\uFF0C/tpdeny \u62D2\u7EDD\u3002",
        "{name} has not asked to teleport to you.": "{name}\u6CA1\u6709\u8BF7\u6C42\u4F20\u9001\u5230\u4F60\u8EAB\u8FB9\u3002",
        "Nobody is asking to teleport to you.": "\u6CA1\u6709\u4EBA\u8BF7\u6C42\u4F20\u9001\u5230\u4F60\u8EAB\u8FB9\u3002",
        "{name} said yes. You are with them now.": "{name}\u540C\u610F\u4E86\u3002\u4F60\u5DF2\u7ECF\u5230\u4E86\u5BF9\u65B9\u8EAB\u8FB9\u3002",
        "{name} is here.": "{name}\u6765\u4E86\u3002",
        "{name} said no.": "{name}\u62D2\u7EDD\u4E86\u3002",
        "Told {name} no.": "\u5DF2\u62D2\u7EDD{name}\u3002",
        'There is no warp called "{name}". /warps lists them.': "\u6CA1\u6709\u53EB\u201C{name}\u201D\u7684\u4F20\u9001\u70B9\u3002\u8F93\u5165 /warps \u67E5\u770B\u5217\u8868\u3002",
        "Warps: {list}. Go to one with /warp and its name.": "\u4F20\u9001\u70B9\uFF1A{list}\u3002\u8F93\u5165 /warp \u52A0\u540D\u79F0\u5C31\u80FD\u8FC7\u53BB\u3002",
        "There are no warps yet. Whoever runs the world makes them with /setwarp and a name.": "\u8FD8\u6CA1\u6709\u4F20\u9001\u70B9\u3002\u4E16\u754C\u7684\u7BA1\u7406\u5458\u53EF\u4EE5\u7528 /setwarp \u52A0\u540D\u79F0\u6765\u8BBE\u7F6E\u3002",
        'No player called "{name}" is online.': "\u6CA1\u6709\u53EB\u201C{name}\u201D\u7684\u73A9\u5BB6\u5728\u7EBF\u3002",
        'Nobody called "{name}" has played here.': "\u6CA1\u6709\u53EB\u201C{name}\u201D\u7684\u4EBA\u5728\u8FD9\u91CC\u73A9\u8FC7\u3002",
        'Nobody called "{name}" has an account here.': "\u8FD9\u91CC\u6CA1\u6709\u53EB\u201C{name}\u201D\u7684\u8D26\u53F7\u3002",
        "{name} is not online any more.": "{name}\u5DF2\u7ECF\u4E0D\u5728\u7EBF\u4E86\u3002",
        "Nobody has whispered to you yet.": "\u8FD8\u6CA1\u6709\u4EBA\u548C\u4F60\u79C1\u804A\u8FC7\u3002",
        "Online ({n}): {list}": "\u5728\u7EBF\uFF08{n}\uFF09\uFF1A{list}",
        "{name}: {list}.": "{name}\uFF1A{list}\u3002",
        "online": "\u5728\u7EBF",
        "offline": "\u79BB\u7EBF",
        "admin": "\u7BA1\u7406\u5458",
        "banned": "\u5DF2\u88AB\u5C01\u7981",
        "in the {dim}": "\u5728{dim}",
        "in the {dim} at {place}": "\u5728{dim}\u7684{place}",
        "last here {when}": "\u4E0A\u6B21\u6765\u662F{when}",
        "{n} claim": "{n}\u5757\u9886\u5730",
        "{n} claims": "{n}\u5757\u9886\u5730",
        "{w} by {d} blocks around {x}, {z}": "\u4EE5{x}, {z}\u4E3A\u4E2D\u5FC3\u7684{w}\xD7{d}\u683C",
        "{w} by {d} blocks around {x}, {z} ({dim})": "{dim}\u91CC\u4EE5{x}, {z}\u4E3A\u4E2D\u5FC3\u7684{w}\xD7{d}\u683C",
        "The radius can be 2 to {most} blocks ({n} if you leave it out).": "\u534A\u5F84\u53EF\u4EE5\u662F2\u5230{most}\u683C\uFF08\u4E0D\u5199\u5C31\u662F{n}\u683C\uFF09\u3002",
        "You already have {n} claims, the most anyone can have. /unclaim one first.": "\u4F60\u5DF2\u7ECF\u6709{n}\u5757\u9886\u5730\u4E86\uFF0C\u8FD9\u662F\u6BCF\u4E2A\u4EBA\u7684\u4E0A\u9650\u3002\u8BF7\u5148\u7528 /unclaim \u653E\u5F03\u4E00\u5757\u3002",
        "That overlaps land you already have.": "\u8FD9\u91CC\u548C\u4F60\u5DF2\u6709\u7684\u9886\u5730\u91CD\u53E0\u4E86\u3002",
        "Too close to {name}'s land. Move away or use a smaller radius.": "\u79BB{name}\u7684\u9886\u5730\u592A\u8FD1\u4E86\u3002\u8D70\u8FDC\u4E00\u70B9\uFF0C\u6216\u8005\u7528\u5C0F\u4E00\u70B9\u7684\u534A\u5F84\u3002",
        "The land around the world spawn is for everyone. Claim a bit farther away.": "\u51FA\u751F\u70B9\u5468\u56F4\u7684\u571F\u5730\u5C5E\u4E8E\u5927\u5BB6\u3002\u8BF7\u8D70\u8FDC\u4E00\u70B9\u518D\u8BBE\u9886\u5730\u3002",
        "This land is yours now: {size}, from the bottom to the sky. Let friends in with /trust and their name.": "\u8FD9\u5757\u5730\u73B0\u5728\u662F\u4F60\u7684\u9886\u5730\uFF1A{size}\uFF0C\u4ECE\u5730\u5E95\u5230\u5929\u7A7A\u3002\u7528 /trust \u52A0\u540D\u5B57\u53EF\u4EE5\u8BA9\u597D\u53CB\u4E00\u8D77\u7528\u3002",
        "Nobody owns this spot. Stand inside the claim you want to give up.": "\u8FD9\u91CC\u4E0D\u662F\u4EFB\u4F55\u4EBA\u7684\u9886\u5730\u3002\u8BF7\u7AD9\u5728\u4F60\u60F3\u653E\u5F03\u7684\u9886\u5730\u91CC\u3002",
        "This is {name}'s land": "\u8FD9\u662F{name}\u7684\u9886\u5730",
        "This is {name}'s land.": "\u8FD9\u662F{name}\u7684\u9886\u5730\u3002",
        "This is {name}'s land. You may build here.": "\u8FD9\u662F{name}\u7684\u9886\u5730\uFF0C\u4F60\u53EF\u4EE5\u5728\u8FD9\u91CC\u5EFA\u9020\u3002",
        "{name}'s land. You may build here": "{name}\u7684\u9886\u5730\uFF0C\u4F60\u53EF\u4EE5\u5728\u8FD9\u91CC\u5EFA\u9020",
        "Entering {name}'s land": "\u8FDB\u5165{name}\u7684\u9886\u5730",
        "This is {name}'s world.": "\u8FD9\u662F{name}\u7684\u4E16\u754C\u3002",
        "This land is free again.": "\u8FD9\u5757\u5730\u4E0D\u518D\u662F\u4F60\u7684\u9886\u5730\u4E86\u3002",
        "{name}'s claim is gone.": "{name}\u7684\u8FD9\u5757\u9886\u5730\u5DF2\u53D6\u6D88\u3002",
        "It is your own land already.": "\u8FD9\u672C\u6765\u5C31\u662F\u4F60\u81EA\u5DF1\u7684\u9886\u5730\u3002",
        "You have no land yet. Stand where you want it and type /claim.": "\u4F60\u8FD8\u6CA1\u6709\u9886\u5730\u3002\u7AD9\u5728\u60F3\u8981\u7684\u5730\u65B9\u8F93\u5165 /claim\u3002",
        "You have no land of your own. /claim protects the {n} blocks around you.": "\u4F60\u8FD8\u6CA1\u6709\u9886\u5730\u3002\u8F93\u5165 /claim \u53EF\u4EE5\u4FDD\u62A4\u4F60\u5468\u56F4{n}\u683C\u7684\u571F\u5730\u3002",
        "{name} can now build on your land.": "{name}\u73B0\u5728\u53EF\u4EE5\u5728\u4F60\u7684\u9886\u5730\u4E0A\u5EFA\u9020\u4E86\u3002",
        "{name} lets you build on their land.": "{name}\u5141\u8BB8\u4F60\u5728\u81EA\u5DF1\u7684\u9886\u5730\u4E0A\u5EFA\u9020\u3002",
        "{name} was not trusted on your land.": "{name}\u672C\u6765\u5C31\u4E0D\u80FD\u5728\u4F60\u7684\u9886\u5730\u4E0A\u5EFA\u9020\u3002",
        "{name} can no longer build on your land.": "{name}\u4E0D\u80FD\u518D\u5728\u4F60\u7684\u9886\u5730\u4E0A\u5EFA\u9020\u4E86\u3002",
        "Claim {n} of {most}: {size}": "\u9886\u5730{n}/{most}\uFF1A{size}",
        "Claim {n} of {most}: {size} (you are here)": "\u9886\u5730{n}/{most}\uFF1A{size}\uFF08\u4F60\u5728\u8FD9\u91CC\uFF09",
        "Trusted: {list}": "\u4FE1\u4EFB\u7684\u4EBA\uFF1A{list}",
        "Trusted: nobody yet. Add friends with /trust and their name.": "\u8FD8\u6CA1\u6709\u4FE1\u4EFB\u7684\u4EBA\u3002\u7528 /trust \u52A0\u540D\u5B57\u6765\u6DFB\u52A0\u597D\u53CB\u3002",
        "Type /worlds alone in the game to go to the list of worlds.": "\u5728\u6E38\u620F\u91CC\u53EA\u8F93\u5165 /worlds \u5C31\u80FD\u56DE\u5230\u4E16\u754C\u5217\u8868\u3002",
        "Type /link alone in the game to copy a link to this world.": "\u5728\u6E38\u620F\u91CC\u53EA\u8F93\u5165 /link \u5C31\u80FD\u590D\u5236\u8FD9\u4E2A\u4E16\u754C\u7684\u94FE\u63A5\u3002",
        "Type /password alone in the game: a private box opens. Never type a password into the chat.": "\u5728\u6E38\u620F\u91CC\u53EA\u8F93\u5165 /password\uFF0C\u4F1A\u6253\u5F00\u4E00\u4E2A\u79C1\u5BC6\u8F93\u5165\u6846\u3002\u4E0D\u8981\u5728\u804A\u5929\u91CC\u8F93\u5165\u5BC6\u7801\u3002",
        "Type /login alone in the game: a private box opens.": "\u5728\u6E38\u620F\u91CC\u53EA\u8F93\u5165 /login\uFF0C\u4F1A\u6253\u5F00\u4E00\u4E2A\u79C1\u5BC6\u8F93\u5165\u6846\u3002",
        "Copied the link to {world}. Send it to your friends.": "\u5DF2\u590D\u5236{world}\u7684\u94FE\u63A5\uFF0C\u53D1\u7ED9\u597D\u53CB\u5427\u3002",
        "Copied the link to {world}. It only works on this computer.": "\u5DF2\u590D\u5236{world}\u7684\u94FE\u63A5\u3002\u5B83\u53EA\u80FD\u5728\u8FD9\u53F0\u7535\u8111\u4E0A\u7528\u3002",
        "The link to {world}: {link}": "{world}\u7684\u94FE\u63A5\uFF1A{link}",
        "You are no longer an admin of this server.": "\u4F60\u4E0D\u518D\u662F\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u7BA1\u7406\u5458\u4E86\u3002",
        "You are no longer an admin of this server. This world is still yours to run.": "\u4F60\u4E0D\u518D\u662F\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u7BA1\u7406\u5458\u4E86\u3002\u8FD9\u4E2A\u4E16\u754C\u4ECD\u7136\u7531\u4F60\u7BA1\u7406\u3002",
        "Pong!": "\u6536\u5230\uFF01",
        "No answer from the server.": "\u670D\u52A1\u5668\u6CA1\u6709\u54CD\u5E94\u3002",
        "The server answers in {n} ms.": "\u670D\u52A1\u5668\u54CD\u5E94\u7528\u4E86{n}\u6BEB\u79D2\u3002",
        "Single player: there is no server to ask.": "\u5355\u4EBA\u6E38\u620F\u6CA1\u6709\u670D\u52A1\u5668\u3002",
        "Seed: {seed}": "\u79CD\u5B50\uFF1A{seed}",
        "Time set to {time}.": "\u65F6\u95F4\u5DF2\u8BBE\u4E3A{time}\u3002",
        "{name} set the time to {time}": "{name}\u628A\u65F6\u95F4\u8BBE\u4E3A{time}",
        "Weather set to {weather}.": "\u5929\u6C14\u5DF2\u8BBE\u4E3A{weather}\u3002",
        "{name} set the weather to {weather}": "{name}\u628A\u5929\u6C14\u8BBE\u4E3A{weather}",
        "Stand somewhere in the Overworld first.": "\u8BF7\u5148\u7AD9\u5728\u4E3B\u4E16\u754C\u91CC\u3002",
        "{name} moved the world spawn to {place}": "{name}\u628A\u4E16\u754C\u51FA\u751F\u70B9\u79FB\u5230\u4E86{place}",
        "A warp name is one word: letters, numbers, _ and -, 20 at most.": "\u4F20\u9001\u70B9\u540D\u79F0\u4E0D\u80FD\u6709\u7A7A\u683C\uFF0C\u53EF\u4EE5\u7528\u6587\u5B57\u3001\u6570\u5B57\u3001_ \u548C -\uFF0C\u6700\u591A20\u4E2A\u5B57\u7B26\u3002",
        "There are too many warps already.": "\u4F20\u9001\u70B9\u5DF2\u7ECF\u592A\u591A\u4E86\u3002",
        "Made the warp {name}. Everyone can use /warp {name}.": "\u5DF2\u8BBE\u7F6E\u4F20\u9001\u70B9{name}\u3002\u6240\u6709\u4EBA\u90FD\u80FD\u7528 /warp {name} \u8FC7\u53BB\u3002",
        "Moved the warp {name}. Everyone can use /warp {name}.": "\u5DF2\u79FB\u52A8\u4F20\u9001\u70B9{name}\u3002\u6240\u6709\u4EBA\u90FD\u80FD\u7528 /warp {name} \u8FC7\u53BB\u3002",
        "Removed the warp {name}.": "\u5DF2\u79FB\u9664\u4F20\u9001\u70B9{name}\u3002",
        "Both players must be online.": "\u4E24\u540D\u73A9\u5BB6\u90FD\u5FC5\u987B\u5728\u7EBF\u3002",
        "{name} is still loading in. Try again in a moment.": "{name}\u8FD8\u5728\u52A0\u8F7D\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002",
        "Coordinates must be numbers (or ~ for relative).": "\u5750\u6807\u5FC5\u987B\u662F\u6570\u5B57\uFF08~ \u8868\u793A\u76F8\u5BF9\u4F4D\u7F6E\uFF09\u3002",
        "That is outside the world.": "\u90A3\u91CC\u5728\u4E16\u754C\u4E4B\u5916\u3002",
        "There are no other players to teleport to in single player.": "\u5355\u4EBA\u6E38\u620F\u91CC\u6CA1\u6709\u5176\u4ED6\u73A9\u5BB6\u53EF\u4EE5\u4F20\u9001\u8FC7\u53BB\u3002",
        "{name} brought you to them.": "{name}\u628A\u4F60\u4F20\u9001\u5230\u4E86\u81EA\u5DF1\u8EAB\u8FB9\u3002",
        "Brought {name} to you.": "\u5DF2\u628A{name}\u4F20\u9001\u5230\u4F60\u8EAB\u8FB9\u3002",
        "Your game mode is now {mode}.": "\u4F60\u7684\u6E38\u620F\u6A21\u5F0F\u73B0\u5728\u662F{mode}\u3002",
        "{name} is now in {mode}.": "{name}\u73B0\u5728\u662F{mode}\u6A21\u5F0F\u3002",
        'There is no item called "{item}".': "\u6CA1\u6709\u53EB\u201C{item}\u201D\u7684\u7269\u54C1\u3002",
        "Gave {n} \xD7 {item} to {name}.": "\u5DF2\u628A{item}\xD7{n}\u7ED9\u4E86{name}\u3002",
        "You feel refreshed.": "\u4F60\u611F\u89C9\u7115\u7136\u4E00\u65B0\u3002",
        "Healed {name}.": "\u5DF2\u6CBB\u7597{name}\u3002",
        "You cannot kick yourself.": "\u4F60\u4E0D\u80FD\u8E22\u51FA\u81EA\u5DF1\u3002",
        "You cannot ban yourself.": "\u4F60\u4E0D\u80FD\u5C01\u7981\u81EA\u5DF1\u3002",
        "You cannot mute yourself.": "\u4F60\u4E0D\u80FD\u7981\u8A00\u81EA\u5DF1\u3002",
        "{name} is banned.": "{name}\u5DF2\u88AB\u5C01\u7981\u3002",
        "{name} is not banned.": "{name}\u6CA1\u6709\u88AB\u5C01\u7981\u3002",
        "{name} can come back.": "{name}\u53EF\u4EE5\u56DE\u6765\u4E86\u3002",
        "Nobody is banned.": "\u6CA1\u6709\u4EBA\u88AB\u5C01\u7981\u3002",
        "Banned ({n}):": "\u5DF2\u5C01\u7981\uFF08{n}\uFF09\uFF1A",
        "{name}, by {admin} {when}": "{name}\uFF0C\u7531{admin}\u4E8E{when}\u5C01\u7981",
        "{name}, by {admin} {when}: {reason}": "{name}\uFF0C\u7531{admin}\u4E8E{when}\u5C01\u7981\uFF1A{reason}",
        "{name} muted you for {time}.": "{name}\u7981\u8A00\u4E86\u4F60{time}\u3002",
        "{name} is muted for {time}.": "{name}\u5DF2\u88AB\u7981\u8A00{time}\u3002",
        "{name} is not muted.": "{name}\u6CA1\u6709\u88AB\u7981\u8A00\u3002",
        "{name} can chat again.": "{name}\u53EF\u4EE5\u91CD\u65B0\u804A\u5929\u4E86\u3002",
        "You can chat again.": "\u4F60\u53EF\u4EE5\u91CD\u65B0\u804A\u5929\u4E86\u3002",
        "Temporary password for {name}: {password}": "{name}\u7684\u4E34\u65F6\u5BC6\u7801\uFF1A{password}",
        "Only you can see this. Tell them privately: the game asks them for a new one when they join.": "\u53EA\u6709\u4F60\u80FD\u770B\u5230\u8FD9\u6761\u6D88\u606F\u3002\u8BF7\u79C1\u4E0B\u544A\u8BC9\u5BF9\u65B9\uFF1A\u52A0\u5165\u65F6\u6E38\u620F\u4F1A\u8BA9\u5BF9\u65B9\u8BBE\u7F6E\u65B0\u5BC6\u7801\u3002",
        "{name} made you a moderator of this world. /help shows the new commands.": "{name}\u8BA9\u4F60\u6210\u4E3A\u4E86\u8FD9\u4E2A\u4E16\u754C\u7684\u7BA1\u7406\u5458\u3002\u8F93\u5165 /help \u67E5\u770B\u65B0\u547D\u4EE4\u3002",
        "{name} can now moderate this world, until they leave.": "{name}\u73B0\u5728\u662F\u8FD9\u4E2A\u4E16\u754C\u7684\u7BA1\u7406\u5458\uFF0C\u76F4\u5230\u79BB\u5F00\u4E3A\u6B62\u3002",
        "You no longer moderate this world.": "\u4F60\u4E0D\u518D\u662F\u8FD9\u4E2A\u4E16\u754C\u7684\u7BA1\u7406\u5458\u4E86\u3002",
        "{name} no longer moderates this world.": "{name}\u4E0D\u518D\u662F\u8FD9\u4E2A\u4E16\u754C\u7684\u7BA1\u7406\u5458\u4E86\u3002",
        "{name} is an admin of this server.": "{name}\u662F\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u7BA1\u7406\u5458\u3002",
        "{name} is not banned from this server.": "{name}\u6CA1\u6709\u88AB\u8FD9\u4E2A\u670D\u52A1\u5668\u5C01\u7981\u3002",
        "{name} is banned from every world on this server.": "{name}\u5DF2\u88AB\u7981\u6B62\u8FDB\u5165\u8FD9\u4E2A\u670D\u52A1\u5668\u7684\u6240\u6709\u4E16\u754C\u3002"
      };
      net_default = net;
    }
  });

  // src/i18n/zh/index.ts
  var zh_exports = {};
  __export(zh_exports, {
    default: () => zh_default
  });
  var zh, zh_default;
  var init_zh = __esm({
    "src/i18n/zh/index.ts"() {
      "use strict";
      init_ui();
      init_things();
      init_play();
      init_net();
      zh = { ...things_default, ...play_default, ...net_default, ...ui_default };
      zh_default = zh;
    }
  });

  // src/i18n/msg.ts
  function m(en, v) {
    return v ? { t: en, v } : { t: en };
  }
  var HAN = /[\u3400-\u9fff]/;
  var WORD = /^[\w-]$/;
  function fill(s, v, say, and) {
    const show = (x) => Array.isArray(x) ? x.map(show).join(and) : typeof x === "object" ? say(x) : String(x);
    return s.replace(/\{(\w+)\}/g, (all, k, at) => {
      if (v[k] === void 0) return all;
      const x = show(v[k]);
      if (!/[a-z]/i.test(x)) return x;
      const l = HAN.test(s[at - 1] ?? "") && WORD.test(x[0]), r = HAN.test(s[at + all.length] ?? "") && WORD.test(x[x.length - 1]);
      return `${l ? " " : ""}${x}${r ? " " : ""}`;
    });
  }

  // src/net/protocol.ts
  var PROTOCOL = 6;
  var NEW_WORLD_GENV = 2;
  var WORLD_NAME_MAX = 24;
  function cleanWorldName(raw) {
    const s = String(raw).normalize("NFC").replace(/[\s\u00a0\u3000]+/g, " ").replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\u115f\u1160\u3164\uffa0]/gu, "").replace(/(\p{M}{2})\p{M}+/gu, "$1").trim();
    return [...s].slice(0, WORLD_NAME_MAX).join("").trim();
  }
  function worldNameProblem(raw) {
    const s = cleanWorldName(raw);
    if (!s) return m("Give the world a name.");
    if (!/[\p{L}\p{N}]/u.test(s)) return m("A world name needs at least one letter or number.");
    return null;
  }
  var sameWorldName = (a, b) => cleanWorldName(a).toLowerCase() === cleanWorldName(b).toLowerCase();
  function minutesText(n) {
    return m(n === 1 ? "{n} minute" : "{n} minutes", { n });
  }
  var RESERVED = /* @__PURE__ */ new Set([
    "server",
    "system",
    "admin",
    "administrator",
    "moderator",
    "console",
    "owner",
    "you",
    "everyone",
    "all",
    "nobody",
    "null",
    "undefined",
    "voxelcraft",
    "harocraft"
  ]);
  function nameProblem(raw) {
    const s = String(raw).normalize("NFC").trim();
    if (!s) return m("Type a name first.");
    if ([...s].length > 16) return m("That name is too long ({n} letters at most).", { n: 16 });
    if (!/^[\p{L}\p{N}_-]+$/u.test(s)) return m("Names can use letters, numbers, _ and - (no spaces).");
    if (/^[\x00-\x7f]*$/.test(s) && s.length < 2) return m("That name is too short.");
    if (!/[\p{L}\p{N}]/u.test(s)) return m("A name needs at least one letter or number.");
    if (RESERVED.has(s.toLowerCase())) return m("That name is reserved. Pick another one.");
    return null;
  }
  var PASSWORD_MIN = 4;
  var PASSWORD_MAX = 64;
  function passwordProblem(pw) {
    if (typeof pw !== "string" || pw.length < PASSWORD_MIN) return m("Use at least {n} characters for the password.", { n: PASSWORD_MIN });
    if (pw.length > PASSWORD_MAX) return m("That password is too long ({n} characters at most).", { n: PASSWORD_MAX });
    return null;
  }

  // server/accounts.ts
  var ITERATIONS = 1e5;
  var ROUNDS = 3;
  var MAX_TOKENS = 6;
  var DAY = 24 * 36e5;
  var TOKEN_LIFE = 90 * DAY;
  var enc = new TextEncoder();
  var b64 = (b) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  var unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  function randomId(bytes = 32) {
    return b64(crypto.getRandomValues(new Uint8Array(bytes)));
  }
  async function derive(pw, salt, it, rounds) {
    let secret = Uint8Array.from(enc.encode(pw.normalize("NFKC")));
    for (let i = 0; i < rounds; i++) {
      const key2 = await crypto.subtle.importKey("raw", secret, "PBKDF2", false, ["deriveBits"]);
      secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: it }, key2, 256));
    }
    return secret;
  }
  var chain = Promise.resolve();
  function queued(job) {
    const run = chain.then(job, job);
    chain = run.catch(() => void 0);
    return run;
  }
  async function hashPassword(pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await queued(() => derive(pw, salt, ITERATIONS, ROUNDS));
    return { salt: b64(salt), hash: b64(hash), it: ITERATIONS, r: ROUNDS };
  }
  async function checkPassword(p, pw) {
    const got = await queued(() => derive(pw, unb64(p.salt), p.it, p.r));
    return same(got, unb64(p.hash));
  }
  function same(a, b) {
    if (a.length !== b.length) return false;
    let d2 = 0;
    for (let i = 0; i < a.length; i++) d2 |= a[i] ^ b[i];
    return d2 === 0;
  }
  var digest = async (s) => b64(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))));
  async function issueToken(a, now) {
    const tok = randomId(32);
    const h = await digest(tok);
    a.tokens = [...a.tokens.filter((t2) => now - t2.at < TOKEN_LIFE), { h, at: now }].slice(-MAX_TOKENS);
    return tok;
  }
  async function checkToken(a, tok, now) {
    if (typeof tok !== "string" || !a.tokens.length || tok.length > 100) return { ok: false };
    const h = await digest(tok);
    const t2 = a.tokens.find((x) => x.h === h && now - x.at < TOKEN_LIFE);
    if (!t2) return { ok: false };
    if (now - t2.at < DAY) return { ok: true };
    t2.at = now;
    return { ok: true, kept: true };
  }
  async function dropToken(a, tok) {
    const h = await digest(tok);
    a.tokens = a.tokens.filter((t2) => t2.h !== h);
  }
  function tempPassword() {
    const words = ["kite", "moss", "lamp", "reef", "plum", "wolf", "fern", "gold", "iron", "snow", "bell", "leaf", "rain", "star", "boat", "cave"];
    const r = crypto.getRandomValues(new Uint32Array(4));
    return `${words[r[0] % 16]}-${1e3 + r[1] % 9e3}-${words[r[2] % 16]}-${100 + r[3] % 900}`;
  }

  // src/net/pack.ts
  var TURN = Math.PI * 2;

  // src/engine/mobs/kinds.ts
  var NEW_CAPTURABLE = ["drowned", "husk", "stray", "slime", "cave_spider", "gloomlure"];
  var MOB_ITEMS = [
    { id: 640, name: "oak_boat", label: "Oak Boat", sprite: "oak_boat", stack: 1 }
  ];

  // src/engine/Blocks.ts
  var ARMOR_HEAD = 0;
  var ARMOR_CHEST = 1;
  var ARMOR_LEGS = 2;
  var ARMOR_FEET = 3;
  var DEFS = /* @__PURE__ */ new Map();
  function blockDef(d2) {
    DEFS.set(d2.id, {
      block: true,
      solid: true,
      opaque: true,
      liquid: false,
      occludes: true,
      stack: 64,
      ...d2
    });
  }
  function itemDef(d2) {
    DEFS.set(d2.id, {
      block: false,
      solid: false,
      opaque: false,
      liquid: false,
      occludes: false,
      hardness: 0,
      sound: "none",
      stack: 64,
      ...d2
    });
  }
  blockDef({
    id: 1 /* GRASS */,
    name: "grass_block",
    label: "Grass Block",
    hardness: 0.6,
    tool: "shovel",
    sound: "grass",
    faces: { top: "grass_top", bottom: "dirt", sides: "grass_side" },
    drop: { id: 2 /* DIRT */, min: 1, max: 1 }
  });
  blockDef({
    id: 2 /* DIRT */,
    name: "dirt",
    label: "Dirt",
    hardness: 0.5,
    tool: "shovel",
    sound: "grass",
    faces: { top: "dirt", bottom: "dirt", sides: "dirt" }
  });
  blockDef({
    id: 3 /* STONE */,
    name: "stone",
    label: "Stone",
    hardness: 1.5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "stone", bottom: "stone", sides: "stone" },
    drop: { id: 4 /* COBBLE */, min: 1, max: 1 }
  });
  blockDef({
    id: 4 /* COBBLE */,
    name: "cobblestone",
    label: "Cobblestone",
    hardness: 2,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "cobble", bottom: "cobble", sides: "cobble" }
  });
  blockDef({
    id: 5 /* SAND */,
    name: "sand",
    label: "Sand",
    hardness: 0.5,
    tool: "shovel",
    sound: "sand",
    faces: { top: "sand", bottom: "sand", sides: "sand" }
  });
  blockDef({
    id: 6 /* LOG */,
    name: "oak_log",
    label: "Oak Log",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    faces: { top: "log_top", bottom: "log_top", sides: "log_side" }
  });
  blockDef({
    id: 7 /* PLANKS */,
    name: "oak_planks",
    label: "Oak Planks",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    faces: { top: "planks", bottom: "planks", sides: "planks" }
  });
  blockDef({
    id: 8 /* LEAVES */,
    name: "oak_leaves",
    label: "Oak Leaves",
    hardness: 0.2,
    sound: "grass",
    opaque: false,
    occludes: true,
    faces: { top: "leaves", bottom: "leaves", sides: "leaves" },
    drop: null
    // handled specially: small chance of an apple
  });
  blockDef({
    id: 9 /* GLASS */,
    name: "glass",
    label: "Glass",
    hardness: 0.3,
    sound: "glass",
    opaque: false,
    occludes: false,
    faces: { top: "glass", bottom: "glass", sides: "glass" },
    drop: null
  });
  blockDef({
    id: 10 /* WATER */,
    name: "water",
    label: "Water",
    hardness: -1,
    sound: "none",
    solid: false,
    opaque: false,
    liquid: true,
    occludes: false,
    faces: { top: "water", bottom: "water", sides: "water" },
    drop: null
  });
  blockDef({
    id: 60 /* LAVA */,
    name: "lava",
    label: "Lava",
    hardness: -1,
    sound: "none",
    solid: false,
    opaque: false,
    liquid: true,
    occludes: false,
    faces: { top: "lava", bottom: "lava", sides: "lava" },
    drop: null
  });
  blockDef({
    id: 62 /* OBSIDIAN */,
    name: "obsidian",
    label: "Obsidian",
    hardness: 9,
    tool: "pickaxe",
    minTier: 8,
    sound: "stone",
    faces: { top: "obsidian", bottom: "obsidian", sides: "obsidian" }
  });
  blockDef({
    id: 11 /* TABLE */,
    name: "crafting_table",
    label: "Crafting Table",
    hardness: 2.5,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    faces: { top: "table_top", bottom: "planks", sides: "table_side", front: "table_front" }
  });
  blockDef({
    id: 12 /* FURNACE */,
    name: "furnace",
    label: "Furnace",
    hardness: 3.5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "furnace_top", bottom: "furnace_top", sides: "furnace_side", front: "furnace_front" }
  });
  blockDef({
    id: 13 /* FURNACE_LIT */,
    name: "furnace_lit",
    label: "Furnace",
    hardness: 3.5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "furnace_top", bottom: "furnace_top", sides: "furnace_side", front: "furnace_front_on" },
    drop: { id: 12 /* FURNACE */, min: 1, max: 1 }
  });
  blockDef({
    id: 14 /* SNOW_GRASS */,
    name: "snow_grass",
    label: "Snowy Grass",
    hardness: 0.6,
    tool: "shovel",
    sound: "grass",
    faces: { top: "snow_top", bottom: "dirt", sides: "snow_side" },
    drop: { id: 2 /* DIRT */, min: 1, max: 1 }
  });
  blockDef({
    id: 15 /* BEDROCK */,
    name: "bedrock",
    label: "Bedrock",
    hardness: -1,
    sound: "stone",
    faces: { top: "bedrock", bottom: "bedrock", sides: "bedrock" },
    drop: null
  });
  blockDef({
    id: 16 /* COAL_ORE */,
    name: "coal_ore",
    label: "Coal Ore",
    hardness: 3,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "coal_ore", bottom: "coal_ore", sides: "coal_ore" },
    drop: { id: 101 /* COAL */, min: 1, max: 2 }
  });
  blockDef({
    id: 17 /* IRON_ORE */,
    name: "iron_ore",
    label: "Iron Ore",
    hardness: 3,
    tool: "pickaxe",
    minTier: 4,
    sound: "stone",
    faces: { top: "iron_ore", bottom: "iron_ore", sides: "iron_ore" }
  });
  blockDef({
    id: 18 /* GOLD_ORE */,
    name: "gold_ore",
    label: "Gold Ore",
    hardness: 3,
    tool: "pickaxe",
    minTier: 6,
    sound: "stone",
    faces: { top: "gold_ore", bottom: "gold_ore", sides: "gold_ore" }
  });
  blockDef({
    id: 19 /* DIAMOND_ORE */,
    name: "diamond_ore",
    label: "Diamond Ore",
    hardness: 3,
    tool: "pickaxe",
    minTier: 6,
    sound: "stone",
    faces: { top: "diamond_ore", bottom: "diamond_ore", sides: "diamond_ore" },
    drop: { id: 116 /* DIAMOND */, min: 1, max: 1 }
  });
  blockDef({
    id: 83 /* AMETHYST_ORE */,
    name: "amethyst_ore",
    label: "Amethyst Ore",
    hardness: 3,
    tool: "pickaxe",
    minTier: 4,
    sound: "stone",
    faces: { top: "amethyst_ore", bottom: "amethyst_ore", sides: "amethyst_ore" },
    drop: { id: 181 /* AMETHYST */, min: 1, max: 2 }
  });
  blockDef({
    id: 20 /* GRAVEL */,
    name: "gravel",
    label: "Gravel",
    hardness: 0.6,
    tool: "shovel",
    sound: "sand",
    faces: { top: "gravel", bottom: "gravel", sides: "gravel" }
    // drop handled specially: 25% flint
  });
  blockDef({
    id: 21 /* SANDSTONE */,
    name: "sandstone",
    label: "Sandstone",
    hardness: 0.8,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "sandstone_top", bottom: "sandstone_top", sides: "sandstone_side" }
  });
  blockDef({
    id: 22 /* STONE_BRICKS */,
    name: "stone_bricks",
    label: "Stone Bricks",
    hardness: 1.5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "stone_bricks", bottom: "stone_bricks", sides: "stone_bricks" }
  });
  blockDef({
    id: 23 /* WOOL */,
    name: "white_wool",
    label: "Wool",
    hardness: 0.8,
    sound: "grass",
    faces: { top: "wool", bottom: "wool", sides: "wool" }
  });
  blockDef({
    id: 24 /* IRON_BLOCK */,
    name: "iron_block",
    label: "Block of Iron",
    hardness: 5,
    tool: "pickaxe",
    minTier: 4,
    sound: "stone",
    faces: { top: "iron_block", bottom: "iron_block", sides: "iron_block" }
  });
  blockDef({
    id: 25 /* GOLD_BLOCK */,
    name: "gold_block",
    label: "Block of Gold",
    hardness: 3,
    tool: "pickaxe",
    minTier: 6,
    sound: "stone",
    faces: { top: "gold_block", bottom: "gold_block", sides: "gold_block" }
  });
  blockDef({
    id: 26 /* DIAMOND_BLOCK */,
    name: "diamond_block",
    label: "Block of Diamond",
    hardness: 5,
    tool: "pickaxe",
    minTier: 6,
    sound: "stone",
    faces: { top: "diamond_block", bottom: "diamond_block", sides: "diamond_block" }
  });
  blockDef({
    id: 27 /* TNT */,
    name: "tnt",
    label: "TNT",
    hardness: 0,
    sound: "grass",
    faces: { top: "tnt_top", bottom: "tnt_top", sides: "tnt_side" }
  });
  blockDef({
    // foot half of a 2-block bed; the head half (B.BED_HEAD) is placed alongside it
    id: 28 /* BED */,
    name: "bed",
    label: "Bed",
    hardness: 0.3,
    sound: "wood",
    // a flat partial model (see Mesher emitBed): don't occlude neighbours or it
    // would punch holes in the blocks around its empty upper half
    opaque: false,
    occludes: false,
    faces: { top: "bed_foot_top", bottom: "planks", sides: "bed_side" }
  });
  blockDef({
    id: 82 /* BED_HEAD */,
    name: "bed_head",
    label: "Bed",
    hardness: 0.3,
    sound: "wood",
    opaque: false,
    occludes: false,
    drop: null,
    // breaking either half drops a single bed item (handled in Player)
    faces: { top: "bed_head_top", bottom: "planks", sides: "bed_side" }
  });
  blockDef({
    id: 98 /* BOOKSHELF */,
    name: "bookshelf",
    label: "Bookshelf",
    hardness: 1.5,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    faces: { top: "planks", bottom: "planks", sides: "bookshelf" },
    drop: { id: 199 /* BOOK */, min: 3, max: 3 }
  });
  blockDef({
    id: 97 /* HAY_BALE */,
    name: "hay_block",
    label: "Hay Bale",
    hardness: 0.5,
    tool: "hoe",
    sound: "grass",
    faces: { top: "hay_top", bottom: "hay_top", sides: "hay_side" }
  });
  blockDef({
    id: 96 /* COAL_BLOCK */,
    name: "coal_block",
    label: "Block of Coal",
    hardness: 5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    fuel: 800,
    faces: { top: "coal_block", bottom: "coal_block", sides: "coal_block" }
  });
  blockDef({
    id: 95 /* QUARTZ_BLOCK */,
    name: "quartz_block",
    label: "Block of Quartz",
    hardness: 0.8,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "quartz_block", bottom: "quartz_block", sides: "quartz_block" }
  });
  blockDef({
    id: 94 /* SMOOTH_STONE */,
    name: "smooth_stone",
    label: "Smooth Stone",
    hardness: 2,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "smooth_stone", bottom: "smooth_stone", sides: "smooth_stone" }
  });
  blockDef({
    id: 50 /* EMERALD_BLOCK */,
    name: "emerald_block",
    label: "Block of Emerald",
    hardness: 5,
    tool: "pickaxe",
    minTier: 6,
    sound: "stone",
    faces: { top: "emerald_block", bottom: "emerald_block", sides: "emerald_block" }
  });
  blockDef({
    // a light-emitting crossed-flame billboard; burns out unless it sits on netherrack
    id: 99 /* FIRE */,
    name: "fire",
    label: "Fire",
    hardness: 0,
    sound: "none",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "fire", bottom: "fire", sides: "fire" },
    drop: null
  });
  blockDef({
    id: 29 /* TORCH */,
    name: "torch",
    label: "Torch",
    hardness: 0,
    sound: "wood",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "torch", bottom: "torch", sides: "torch" }
  });
  blockDef({
    id: 30 /* CHEST */,
    name: "chest",
    label: "Chest",
    hardness: 2.5,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    faces: { top: "chest_top", bottom: "chest_top", sides: "chest_side", front: "chest_front" }
  });
  blockDef({
    id: 40 /* CHEST_LOOT */,
    name: "chest_loot",
    label: "Chest",
    hardness: 2.5,
    tool: "axe",
    sound: "wood",
    faces: { top: "chest_top", bottom: "chest_top", sides: "chest_side", front: "chest_front" },
    drop: { id: 30 /* CHEST */, min: 1, max: 1 }
  });
  blockDef({
    id: 31 /* BIRCH_LOG */,
    name: "birch_log",
    label: "Birch Log",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    faces: { top: "birch_log_top", bottom: "birch_log_top", sides: "birch_log_side" }
  });
  blockDef({
    id: 32 /* SPRUCE_LOG */,
    name: "spruce_log",
    label: "Spruce Log",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    faces: { top: "spruce_log_top", bottom: "spruce_log_top", sides: "spruce_log_side" }
  });
  blockDef({
    id: 33 /* BIRCH_LEAVES */,
    name: "birch_leaves",
    label: "Birch Leaves",
    hardness: 0.2,
    sound: "grass",
    opaque: false,
    occludes: true,
    faces: { top: "birch_leaves", bottom: "birch_leaves", sides: "birch_leaves" },
    drop: null
  });
  blockDef({
    id: 34 /* SPRUCE_LEAVES */,
    name: "spruce_leaves",
    label: "Spruce Leaves",
    hardness: 0.2,
    sound: "grass",
    opaque: false,
    occludes: true,
    faces: { top: "spruce_leaves", bottom: "spruce_leaves", sides: "spruce_leaves" },
    drop: null
  });
  blockDef({
    id: 80 /* JUNGLE_LOG */,
    name: "jungle_log",
    label: "Jungle Log",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    faces: { top: "jungle_log_top", bottom: "jungle_log_top", sides: "jungle_log_side" }
  });
  blockDef({
    id: 81 /* JUNGLE_LEAVES */,
    name: "jungle_leaves",
    label: "Jungle Leaves",
    hardness: 0.2,
    sound: "grass",
    opaque: false,
    occludes: true,
    faces: { top: "jungle_leaves", bottom: "jungle_leaves", sides: "jungle_leaves" },
    drop: null
  });
  blockDef({
    id: 35 /* POPPY */,
    name: "poppy",
    label: "Poppy",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "poppy", bottom: "poppy", sides: "poppy" }
  });
  blockDef({
    id: 36 /* DANDELION */,
    name: "dandelion",
    label: "Dandelion",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "dandelion", bottom: "dandelion", sides: "dandelion" }
  });
  blockDef({
    id: 37 /* TALL_GRASS */,
    name: "short_grass",
    label: "Grass",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "tall_grass", bottom: "tall_grass", sides: "tall_grass" },
    drop: null
  });
  blockDef({
    id: 38 /* CACTUS */,
    name: "cactus",
    label: "Cactus",
    hardness: 0.4,
    sound: "grass",
    opaque: false,
    occludes: true,
    faces: { top: "cactus_top", bottom: "cactus_top", sides: "cactus_side" }
  });
  blockDef({
    id: 39 /* SUGAR_CANE */,
    name: "sugar_cane",
    label: "Sugar Cane",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "sugar_cane", bottom: "sugar_cane", sides: "sugar_cane" }
  });
  blockDef({
    id: 41 /* FARMLAND */,
    name: "farmland",
    label: "Farmland",
    hardness: 0.5,
    tool: "shovel",
    sound: "grass",
    faces: { top: "farmland_top", bottom: "dirt", sides: "dirt" },
    drop: { id: 2 /* DIRT */, min: 1, max: 1 }
  });
  blockDef({
    id: 42 /* WHEAT_0 */,
    name: "wheat_stage0",
    label: "Wheat",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "wheat_0", bottom: "wheat_0", sides: "wheat_0" },
    drop: null
    // handled specially: seeds
  });
  blockDef({
    id: 43 /* WHEAT_1 */,
    name: "wheat_stage1",
    label: "Wheat",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "wheat_1", bottom: "wheat_1", sides: "wheat_1" },
    drop: null
  });
  blockDef({
    id: 44 /* WHEAT_2 */,
    name: "wheat_stage2",
    label: "Wheat",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "wheat_2", bottom: "wheat_2", sides: "wheat_2" },
    drop: null
    // handled specially: wheat + seeds
  });
  blockDef({
    id: 51 /* CARROT_0 */,
    name: "carrots_stage0",
    label: "Carrots",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "carrot_0", bottom: "carrot_0", sides: "carrot_0" },
    drop: null
  });
  blockDef({
    id: 52 /* CARROT_1 */,
    name: "carrots_stage1",
    label: "Carrots",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "carrot_1", bottom: "carrot_1", sides: "carrot_1" },
    drop: null
  });
  blockDef({
    id: 53 /* CARROT_2 */,
    name: "carrots_stage2",
    label: "Carrots",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "carrot_2", bottom: "carrot_2", sides: "carrot_2" },
    drop: null
  });
  blockDef({
    id: 54 /* POTATO_0 */,
    name: "potatoes_stage0",
    label: "Potatoes",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "potato_0", bottom: "potato_0", sides: "potato_0" },
    drop: null
  });
  blockDef({
    id: 55 /* POTATO_1 */,
    name: "potatoes_stage1",
    label: "Potatoes",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "potato_1", bottom: "potato_1", sides: "potato_1" },
    drop: null
  });
  blockDef({
    id: 56 /* POTATO_2 */,
    name: "potatoes_stage2",
    label: "Potatoes",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "potato_2", bottom: "potato_2", sides: "potato_2" },
    drop: null
  });
  blockDef({
    id: 57 /* BEETROOT_0 */,
    name: "beetroots_stage0",
    label: "Beetroots",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "beetroot_0", bottom: "beetroot_0", sides: "beetroot_0" },
    drop: null
  });
  blockDef({
    id: 58 /* BEETROOT_1 */,
    name: "beetroots_stage1",
    label: "Beetroots",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "beetroot_1", bottom: "beetroot_1", sides: "beetroot_1" },
    drop: null
  });
  blockDef({
    id: 59 /* BEETROOT_2 */,
    name: "beetroots_stage2",
    label: "Beetroots",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "beetroot_2", bottom: "beetroot_2", sides: "beetroot_2" },
    drop: null
  });
  blockDef({
    id: 45 /* SAPLING */,
    name: "oak_sapling",
    label: "Sapling",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "sapling", bottom: "sapling", sides: "sapling" }
  });
  blockDef({
    id: 46 /* DOOR_LOWER */,
    name: "oak_door_bottom",
    label: "Wooden Door",
    hardness: 1,
    tool: "axe",
    sound: "wood",
    fuel: 10,
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "door_top", bottom: "door_top", sides: "door_lower", front: "door_lower" }
  });
  blockDef({
    id: 47 /* DOOR_UPPER */,
    name: "oak_door_top",
    label: "Wooden Door",
    hardness: 1,
    tool: "axe",
    sound: "wood",
    fuel: 10,
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "door_top", bottom: "door_top", sides: "door_upper", front: "door_upper" },
    drop: null
    // only the lower half drops a door item
  });
  blockDef({
    id: 48 /* LADDER */,
    name: "ladder",
    label: "Ladder",
    hardness: 0.4,
    tool: "axe",
    sound: "wood",
    fuel: 2,
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "ladder", bottom: "ladder", sides: "ladder", front: "ladder" }
  });
  blockDef({
    id: 49 /* TRAPDOOR */,
    name: "oak_trapdoor",
    label: "Wooden Trapdoor",
    hardness: 1,
    tool: "axe",
    sound: "wood",
    fuel: 10,
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "trapdoor", bottom: "trapdoor", sides: "trapdoor" }
  });
  itemDef({ id: 100 /* STICK */, name: "stick", label: "Stick", sprite: "stick", fuel: 5 });
  itemDef({ id: 101 /* COAL */, name: "coal", label: "Coal", sprite: "coal", fuel: 80 });
  itemDef({ id: 114 /* IRON_INGOT */, name: "iron_ingot", label: "Iron Ingot", sprite: "iron_ingot" });
  itemDef({ id: 115 /* GOLD_INGOT */, name: "gold_ingot", label: "Gold Ingot", sprite: "gold_ingot" });
  itemDef({ id: 116 /* DIAMOND */, name: "diamond", label: "Diamond", sprite: "diamond" });
  itemDef({ id: 117 /* FLINT */, name: "flint", label: "Flint", sprite: "flint" });
  itemDef({ id: 118 /* FEATHER */, name: "feather", label: "Feather", sprite: "feather" });
  itemDef({ id: 119 /* STRING */, name: "string", label: "String", sprite: "string" });
  itemDef({ id: 120 /* GUNPOWDER */, name: "gunpowder", label: "Gunpowder", sprite: "gunpowder" });
  itemDef({ id: 127 /* ARROW */, name: "arrow", label: "Arrow", sprite: "arrow" });
  itemDef({ id: 128 /* BOW */, name: "bow", label: "Bow", sprite: "bow", stack: 1, bow: true, durability: 385 });
  var TIERS = {
    wood: { tier: 2, dur: 60, speed: 2 },
    stone: { tier: 4, dur: 132, speed: 4 },
    iron: { tier: 6, dur: 251, speed: 6 },
    diamond: { tier: 8, dur: 1562, speed: 8 },
    gold: { tier: 2, dur: 33, speed: 12 }
  };
  function toolDef(id, mat, kind, damage) {
    const matLabel = mat === "gold" ? "Golden" : `${mat[0].toUpperCase()}${mat.slice(1)}`;
    const label = `${matLabel} ${kind[0].toUpperCase()}${kind.slice(1)}`;
    const matName = mat === "wood" ? "wooden" : mat === "gold" ? "golden" : mat;
    itemDef({
      id,
      name: `${matName}_${kind}`,
      label,
      sprite: `${mat}_${kind}`,
      stack: 1,
      toolInfo: { kind, tier: TIERS[mat].tier, damage, speed: TIERS[mat].speed },
      durability: TIERS[mat].dur
    });
  }
  toolDef(102 /* WOOD_PICK */, "wood", "pickaxe", 2);
  toolDef(103 /* WOOD_AXE */, "wood", "axe", 5);
  toolDef(104 /* WOOD_SHOVEL */, "wood", "shovel", 2);
  toolDef(105 /* WOOD_SWORD */, "wood", "sword", 4);
  toolDef(106 /* STONE_PICK */, "stone", "pickaxe", 3);
  toolDef(107 /* STONE_AXE */, "stone", "axe", 6);
  toolDef(108 /* STONE_SHOVEL */, "stone", "shovel", 3);
  toolDef(109 /* STONE_SWORD */, "stone", "sword", 5);
  toolDef(129 /* IRON_PICK */, "iron", "pickaxe", 4);
  toolDef(130 /* IRON_AXE */, "iron", "axe", 7);
  toolDef(131 /* IRON_SHOVEL */, "iron", "shovel", 4);
  toolDef(132 /* IRON_SWORD */, "iron", "sword", 6);
  toolDef(133 /* DIAMOND_PICK */, "diamond", "pickaxe", 5);
  toolDef(134 /* DIAMOND_AXE */, "diamond", "axe", 8);
  toolDef(135 /* DIAMOND_SHOVEL */, "diamond", "shovel", 5);
  toolDef(136 /* DIAMOND_SWORD */, "diamond", "sword", 7);
  toolDef(185 /* GOLD_PICK */, "gold", "pickaxe", 2);
  toolDef(186 /* GOLD_AXE */, "gold", "axe", 5);
  toolDef(187 /* GOLD_SHOVEL */, "gold", "shovel", 2);
  toolDef(188 /* GOLD_SWORD */, "gold", "sword", 4);
  itemDef({
    id: 184 /* SHEARS */,
    name: "shears",
    label: "Shears",
    sprite: "shears",
    stack: 1,
    toolInfo: { kind: "shears", tier: 2, damage: 1 },
    durability: 238
  });
  itemDef({ id: 196 /* SHIELD */, name: "shield", label: "Shield", sprite: "shield", stack: 1, durability: 336, fuel: 15 });
  itemDef({ id: 197 /* SPYGLASS */, name: "spyglass", label: "Spyglass", sprite: "spyglass", stack: 1 });
  itemDef({ id: 198 /* PAPER */, name: "paper", label: "Paper", sprite: "paper" });
  itemDef({ id: 199 /* BOOK */, name: "book", label: "Book", sprite: "book" });
  itemDef({ id: 110 /* PORKCHOP */, name: "porkchop", label: "Raw Porkchop", sprite: "porkchop", food: 3, sat: 1.8 });
  itemDef({ id: 111 /* COOKED_PORKCHOP */, name: "cooked_porkchop", label: "Cooked Porkchop", sprite: "cooked_porkchop", food: 8, sat: 12.8 });
  itemDef({ id: 112 /* CHICKEN */, name: "chicken", label: "Raw Chicken", sprite: "chicken", food: 2, sat: 1.2 });
  itemDef({ id: 113 /* COOKED_CHICKEN */, name: "cooked_chicken", label: "Cooked Chicken", sprite: "cooked_chicken", food: 6, sat: 7.2 });
  itemDef({ id: 121 /* MUTTON */, name: "mutton", label: "Raw Mutton", sprite: "mutton", food: 2, sat: 1.2 });
  itemDef({ id: 122 /* COOKED_MUTTON */, name: "cooked_mutton", label: "Cooked Mutton", sprite: "cooked_mutton", food: 6, sat: 9.6 });
  itemDef({ id: 123 /* BEEF */, name: "beef", label: "Raw Beef", sprite: "beef", food: 3, sat: 1.8 });
  itemDef({ id: 124 /* COOKED_BEEF */, name: "cooked_beef", label: "Steak", sprite: "cooked_beef", food: 8, sat: 12.8 });
  itemDef({ id: 125 /* ROTTEN_FLESH */, name: "rotten_flesh", label: "Rotten Flesh", sprite: "rotten_flesh", food: 2, sat: 0.4 });
  itemDef({ id: 126 /* APPLE */, name: "apple", label: "Apple", sprite: "apple", food: 4, sat: 2.4 });
  itemDef({ id: 137 /* SEEDS */, name: "wheat_seeds", label: "Seeds", sprite: "seeds" });
  itemDef({ id: 138 /* WHEAT */, name: "wheat", label: "Wheat", sprite: "wheat" });
  itemDef({ id: 139 /* BREAD */, name: "bread", label: "Bread", sprite: "bread", food: 5, sat: 6 });
  itemDef({ id: 149 /* CARROT */, name: "carrot", label: "Carrot", sprite: "carrot", food: 3, sat: 3.6 });
  itemDef({ id: 150 /* POTATO */, name: "potato", label: "Potato", sprite: "potato", food: 1, sat: 0.6 });
  itemDef({ id: 151 /* BAKED_POTATO */, name: "baked_potato", label: "Baked Potato", sprite: "baked_potato", food: 5, sat: 6 });
  itemDef({ id: 152 /* BEETROOT */, name: "beetroot", label: "Beetroot", sprite: "beetroot", food: 1, sat: 1.2 });
  itemDef({ id: 153 /* BEETROOT_SEEDS */, name: "beetroot_seeds", label: "Beetroot Seeds", sprite: "beetroot_seeds" });
  itemDef({ id: 154 /* BOWL */, name: "bowl", label: "Bowl", sprite: "bowl", stack: 16, fuel: 2 });
  itemDef({ id: 155 /* BEETROOT_SOUP */, name: "beetroot_soup", label: "Beetroot Soup", sprite: "beetroot_soup", food: 6, sat: 7.2, stack: 1 });
  itemDef({ id: 156 /* VEGETABLE_STEW */, name: "vegetable_stew", label: "Vegetable Stew", sprite: "vegetable_stew", food: 8, sat: 9.6, stack: 1 });
  itemDef({ id: 157 /* GOLDEN_CARROT */, name: "golden_carrot", label: "Golden Carrot", sprite: "golden_carrot", food: 6, sat: 14.4 });
  itemDef({
    id: 193 /* GOLDEN_APPLE */,
    name: "golden_apple",
    label: "Golden Apple",
    sprite: "golden_apple",
    food: 4,
    sat: 9.6,
    alwaysEdible: true
  });
  itemDef({
    id: 194 /* ENCHANTED_GOLDEN_APPLE */,
    name: "enchanted_golden_apple",
    label: "Enchanted Golden Apple",
    sprite: "enchanted_golden_apple",
    food: 4,
    sat: 9.6,
    alwaysEdible: true
  });
  itemDef({
    id: 140 /* HOE */,
    name: "wooden_hoe",
    label: "Hoe",
    sprite: "hoe",
    stack: 1,
    toolInfo: { kind: "hoe", tier: 2, damage: 1 },
    durability: 120
  });
  itemDef({ id: 141 /* WOOD_DOOR */, name: "oak_door", label: "Wooden Door", sprite: "wood_door" });
  itemDef({ id: 142 /* BONE */, name: "bone", label: "Bone", sprite: "bone" });
  itemDef({ id: 158 /* BONE_MEAL */, name: "bone_meal", label: "Bone Meal", sprite: "bone_meal" });
  itemDef({ id: 159 /* LEATHER */, name: "leather", label: "Leather", sprite: "leather" });
  itemDef({ id: 160 /* SADDLE */, name: "saddle", label: "Saddle", sprite: "saddle", stack: 1 });
  itemDef({ id: 161 /* HORSE_ARMOR */, name: "iron_horse_armor", label: "Iron Horse Armor", sprite: "horse_armor", stack: 1 });
  itemDef({ id: 143 /* EMERALD */, name: "emerald", label: "Emerald", sprite: "emerald" });
  itemDef({
    id: 144 /* FISHING_ROD */,
    name: "fishing_rod",
    label: "Fishing Rod",
    sprite: "fishing_rod",
    stack: 1,
    durability: 64
  });
  itemDef({ id: 145 /* RAW_FISH */, name: "cod", label: "Raw Fish", sprite: "raw_fish", food: 2, sat: 0.4 });
  itemDef({ id: 146 /* COOKED_FISH */, name: "cooked_cod", label: "Cooked Fish", sprite: "cooked_fish", food: 5, sat: 6 });
  itemDef({ id: 147 /* COMPASS */, name: "compass", label: "Compass", sprite: "compass", stack: 1 });
  itemDef({ id: 148 /* CLOCK */, name: "clock", label: "Clock", sprite: "clock", stack: 1 });
  function armorDef(id, name, label, sprite, slot, points, durability) {
    itemDef({ id, name, label, sprite, stack: 1, durability, armor: { slot, points } });
  }
  armorDef(162 /* LEATHER_HELMET */, "leather_helmet", "Leather Cap", "leather_helmet", ARMOR_HEAD, 1, 55);
  armorDef(163 /* LEATHER_CHEST */, "leather_chestplate", "Leather Tunic", "leather_chest", ARMOR_CHEST, 3, 80);
  armorDef(164 /* LEATHER_LEGS */, "leather_leggings", "Leather Pants", "leather_legs", ARMOR_LEGS, 2, 75);
  armorDef(165 /* LEATHER_BOOTS */, "leather_boots", "Leather Boots", "leather_boots", ARMOR_FEET, 1, 65);
  armorDef(166 /* IRON_HELMET */, "iron_helmet", "Iron Helmet", "iron_helmet", ARMOR_HEAD, 2, 165);
  armorDef(167 /* IRON_CHEST */, "iron_chestplate", "Iron Chestplate", "iron_chest", ARMOR_CHEST, 6, 240);
  armorDef(168 /* IRON_LEGS */, "iron_leggings", "Iron Leggings", "iron_legs", ARMOR_LEGS, 5, 225);
  armorDef(169 /* IRON_BOOTS */, "iron_boots", "Iron Boots", "iron_boots", ARMOR_FEET, 2, 195);
  armorDef(170 /* DIAMOND_HELMET */, "diamond_helmet", "Diamond Helmet", "diamond_helmet", ARMOR_HEAD, 3, 363);
  armorDef(171 /* DIAMOND_CHEST */, "diamond_chestplate", "Diamond Chestplate", "diamond_chest", ARMOR_CHEST, 8, 528);
  armorDef(172 /* DIAMOND_LEGS */, "diamond_leggings", "Diamond Leggings", "diamond_legs", ARMOR_LEGS, 6, 495);
  armorDef(173 /* DIAMOND_BOOTS */, "diamond_boots", "Diamond Boots", "diamond_boots", ARMOR_FEET, 3, 429);
  armorDef(189 /* GOLD_HELMET */, "golden_helmet", "Golden Helmet", "gold_helmet", ARMOR_HEAD, 2, 77);
  armorDef(190 /* GOLD_CHEST */, "golden_chestplate", "Golden Chestplate", "gold_chest", ARMOR_CHEST, 5, 112);
  armorDef(191 /* GOLD_LEGS */, "golden_leggings", "Golden Leggings", "gold_legs", ARMOR_LEGS, 3, 105);
  armorDef(192 /* GOLD_BOOTS */, "golden_boots", "Golden Boots", "gold_boots", ARMOR_FEET, 1, 91);
  itemDef({ id: 174 /* BUCKET */, name: "bucket", label: "Bucket", sprite: "bucket", stack: 16 });
  itemDef({ id: 175 /* WATER_BUCKET */, name: "water_bucket", label: "Water Bucket", sprite: "water_bucket", stack: 1 });
  itemDef({ id: 176 /* LAVA_BUCKET */, name: "lava_bucket", label: "Lava Bucket", sprite: "lava_bucket", stack: 1, fuel: 1e3 });
  itemDef({ id: 195 /* MILK_BUCKET */, name: "milk_bucket", label: "Milk Bucket", sprite: "milk_bucket", stack: 1, alwaysEdible: true });
  blockDef({
    id: 63 /* PORTAL */,
    name: "portal",
    label: "Nether Portal",
    hardness: -1,
    sound: "glass",
    faces: { top: "portal", bottom: "portal", sides: "portal" },
    solid: false,
    opaque: false,
    occludes: false
  });
  blockDef({
    id: 64 /* NETHERRACK */,
    name: "netherrack",
    label: "Netherrack",
    hardness: 0.4,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "netherrack", bottom: "netherrack", sides: "netherrack" }
  });
  blockDef({
    id: 65 /* GLOWSTONE */,
    name: "glowstone",
    label: "Glowstone",
    hardness: 0.3,
    sound: "glass",
    faces: { top: "glowstone", bottom: "glowstone", sides: "glowstone" }
  });
  blockDef({
    id: 66 /* SOUL_SAND */,
    name: "soul_sand",
    label: "Soul Sand",
    hardness: 0.5,
    tool: "shovel",
    sound: "sand",
    faces: { top: "soul_sand", bottom: "soul_sand", sides: "soul_sand" }
  });
  blockDef({
    id: 67 /* QUARTZ_ORE */,
    name: "nether_quartz_ore",
    label: "Nether Quartz Ore",
    hardness: 2,
    tool: "pickaxe",
    minTier: 4,
    sound: "stone",
    faces: { top: "nether_quartz_ore", bottom: "nether_quartz_ore", sides: "nether_quartz_ore" },
    drop: { id: 178 /* QUARTZ */, min: 1, max: 1 }
  });
  blockDef({
    id: 78 /* MAGMA */,
    name: "magma",
    label: "Magma Block",
    hardness: 0.5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "magma", bottom: "magma", sides: "magma" }
  });
  blockDef({
    id: 79 /* NETHER_BRICKS */,
    name: "nether_bricks",
    label: "Nether Bricks",
    hardness: 2,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "nether_bricks", bottom: "nether_bricks", sides: "nether_bricks" }
  });
  blockDef({
    id: 68 /* REDSTONE_WIRE */,
    name: "redstone_dust",
    label: "Redstone Dust",
    hardness: 0,
    sound: "stone",
    faces: { top: "redstone_dust", bottom: "redstone_dust", sides: "redstone_dust" },
    solid: false,
    opaque: false,
    occludes: false,
    drop: { id: 179 /* REDSTONE */, min: 1, max: 1 }
  });
  blockDef({
    id: 69 /* REDSTONE_LAMP */,
    name: "redstone_lamp",
    label: "Redstone Lamp",
    hardness: 0.3,
    sound: "glass",
    faces: { top: "redstone_lamp", bottom: "redstone_lamp", sides: "redstone_lamp" }
  });
  blockDef({
    id: 70 /* REDSTONE_LAMP_LIT */,
    name: "redstone_lamp_lit",
    label: "Redstone Lamp Lit",
    hardness: 0.3,
    sound: "glass",
    faces: { top: "redstone_lamp_lit", bottom: "redstone_lamp_lit", sides: "redstone_lamp_lit" }
  });
  blockDef({
    id: 71 /* LEVER */,
    name: "lever",
    label: "Lever",
    hardness: 0.5,
    sound: "wood",
    faces: { top: "lever", bottom: "lever", sides: "lever" },
    solid: false,
    opaque: false,
    occludes: false
  });
  blockDef({
    id: 72 /* WOODEN_BUTTON */,
    name: "wooden_button",
    label: "Wooden Button",
    hardness: 0.5,
    sound: "wood",
    faces: { top: "planks", bottom: "planks", sides: "planks" },
    solid: false,
    opaque: false,
    occludes: false
  });
  blockDef({
    id: 73 /* STONE_BUTTON */,
    name: "stone_button",
    label: "Stone Button",
    hardness: 0.5,
    sound: "stone",
    faces: { top: "stone", bottom: "stone", sides: "stone" },
    solid: false,
    opaque: false,
    occludes: false
  });
  blockDef({
    id: 74 /* PISTON */,
    name: "piston",
    label: "Piston",
    hardness: 1.5,
    tool: "pickaxe",
    sound: "stone",
    faces: { top: "piston_top", bottom: "piston_bottom", sides: "piston_side" }
  });
  blockDef({
    id: 75 /* STICKY_PISTON */,
    name: "sticky_piston",
    label: "Sticky Piston",
    hardness: 1.5,
    tool: "pickaxe",
    sound: "stone",
    faces: { top: "piston_top_sticky", bottom: "piston_bottom", sides: "piston_side" }
  });
  blockDef({
    id: 76 /* PRESSURE_PLATE */,
    name: "pressure_plate",
    label: "Oak Pressure Plate",
    hardness: 0.5,
    sound: "wood",
    faces: { top: "planks", bottom: "planks", sides: "planks" },
    solid: false,
    opaque: false,
    occludes: false
  });
  blockDef({
    id: 77 /* PISTON_HEAD */,
    name: "piston_head",
    label: "Piston Head",
    hardness: 1.5,
    sound: "stone",
    faces: { top: "piston_top", bottom: "piston_bottom", sides: "piston_side" },
    solid: true,
    opaque: false,
    occludes: false
  });
  itemDef({ id: 177 /* FLINT_AND_STEEL */, name: "flint_and_steel", label: "Flint and Steel", sprite: "flint_and_steel", stack: 1, durability: 64 });
  itemDef({ id: 178 /* QUARTZ */, name: "quartz", label: "Nether Quartz", sprite: "quartz", stack: 64 });
  itemDef({ id: 179 /* REDSTONE */, name: "redstone", label: "Redstone Dust", sprite: "redstone", stack: 64 });
  itemDef({ id: 180 /* NETHER_BRICK */, name: "nether_brick", label: "Nether Brick", sprite: "nether_brick", stack: 64 });
  itemDef({ id: 181 /* AMETHYST */, name: "amethyst", label: "Amethyst", sprite: "amethyst", stack: 64 });
  itemDef({ id: 182 /* MOB_CATCHER */, name: "mob_catcher", label: "Mob Catcher", sprite: "mob_catcher", stack: 16 });
  itemDef({ id: 183 /* MOB_CATCHER_FILLED */, name: "mob_catcher_filled", label: "Captured Mob", sprite: "mob_catcher_filled", stack: 1 });
  function cube(id, name, label, tile, extra = {}) {
    blockDef({
      id,
      name,
      label,
      hardness: 1.5,
      tool: "pickaxe",
      minTier: 2,
      sound: "stone",
      faces: { top: tile, bottom: tile, sides: tile },
      ...extra
    });
  }
  cube(84 /* BRICKS */, "bricks", "Bricks", "bricks", { hardness: 2 });
  cube(85 /* CLAY */, "clay", "Clay", "clay", {
    hardness: 0.6,
    tool: "shovel",
    minTier: void 0,
    sound: "sand",
    drop: { id: 300 /* CLAY_BALL */, min: 4, max: 4 }
  });
  cube(86 /* MOSSY_COBBLE */, "mossy_cobblestone", "Mossy Cobblestone", "mossy_cobble", { hardness: 2 });
  cube(87 /* MOSSY_STONE_BRICKS */, "mossy_stone_bricks", "Mossy Stone Bricks", "mossy_stone_bricks");
  cube(88 /* CRACKED_STONE_BRICKS */, "cracked_stone_bricks", "Cracked Stone Bricks", "cracked_stone_bricks");
  cube(237 /* CHISELED_STONE_BRICKS */, "chiseled_stone_bricks", "Chiseled Stone Bricks", "chiseled_stone_bricks");
  cube(89 /* SNOW_BLOCK */, "snow_block", "Snow Block", "snow_top", {
    hardness: 0.2,
    tool: "shovel",
    minTier: void 0,
    sound: "sand",
    drop: { id: 302 /* SNOWBALL */, min: 4, max: 4 }
  });
  cube(90 /* ICE */, "ice", "Ice", "ice", {
    hardness: 0.5,
    minTier: void 0,
    sound: "glass",
    drop: null
    // melts to water (handled in Player)
  });
  cube(91 /* PACKED_ICE */, "packed_ice", "Packed Ice", "packed_ice", { hardness: 0.5, minTier: void 0, sound: "glass" });
  cube(92 /* TERRACOTTA */, "terracotta", "Terracotta", "terracotta", { hardness: 1.25 });
  blockDef({
    id: 93 /* PUMPKIN */,
    name: "pumpkin",
    label: "Pumpkin",
    hardness: 1,
    tool: "axe",
    sound: "wood",
    faces: { top: "pumpkin_top", bottom: "pumpkin_top", sides: "pumpkin_side" }
  });
  blockDef({
    id: 61 /* JACK_O_LANTERN */,
    name: "jack_o_lantern",
    label: "Jack o'Lantern",
    hardness: 1,
    tool: "axe",
    sound: "wood",
    faces: { top: "pumpkin_top", bottom: "pumpkin_top", sides: "pumpkin_side", front: "jack_o_lantern" }
  });
  blockDef({
    id: 200 /* MELON */,
    name: "melon",
    label: "Melon",
    hardness: 1,
    tool: "axe",
    sound: "wood",
    faces: { top: "melon_top", bottom: "melon_top", sides: "melon_side" },
    drop: { id: 306 /* MELON_SLICE */, min: 3, max: 7 }
  });
  for (const [id, name, label, tile, seeds] of [
    [201 /* PUMPKIN_STEM */, "pumpkin_stem", "Pumpkin Stem", "pumpkin_stem", 307 /* PUMPKIN_SEEDS */],
    [202 /* MELON_STEM */, "melon_stem", "Melon Stem", "melon_stem", 308 /* MELON_SEEDS */]
  ]) {
    blockDef({
      id,
      name,
      label,
      hardness: 0,
      sound: "grass",
      solid: false,
      opaque: false,
      occludes: false,
      faces: { top: tile, bottom: tile, sides: tile },
      drop: { id: seeds, min: 1, max: 1 }
    });
  }
  var WOOL_COLORS = [
    [203 /* RED_WOOL */, 320 /* RED_DYE */, "red", "Red", "#b02e26"],
    [204 /* ORANGE_WOOL */, 321 /* ORANGE_DYE */, "orange", "Orange", "#f9801d"],
    [205 /* YELLOW_WOOL */, 322 /* YELLOW_DYE */, "yellow", "Yellow", "#fed83d"],
    [206 /* LIME_WOOL */, 323 /* LIME_DYE */, "lime", "Lime", "#80c71f"],
    [207 /* CYAN_WOOL */, 324 /* CYAN_DYE */, "cyan", "Cyan", "#169c9c"],
    [208 /* BLUE_WOOL */, 325 /* BLUE_DYE */, "blue", "Blue", "#3c44aa"],
    [209 /* PURPLE_WOOL */, 326 /* PURPLE_DYE */, "purple", "Purple", "#8932b8"],
    [210 /* BLACK_WOOL */, 327 /* BLACK_DYE */, "black", "Black", "#1d1d21"]
  ];
  for (const [id, dye, stem, label] of WOOL_COLORS) {
    blockDef({
      id,
      name: `${stem}_wool`,
      label: `${label} Wool`,
      hardness: 0.8,
      sound: "grass",
      faces: { top: `${stem}_wool`, bottom: `${stem}_wool`, sides: `${stem}_wool` }
    });
    itemDef({ id: dye, name: `${stem}_dye`, label: `${label} Dye`, sprite: `${stem}_dye` });
  }
  for (const [id, name, label] of [
    [211 /* CORNFLOWER */, "cornflower", "Cornflower"],
    [212 /* ALLIUM */, "allium", "Allium"],
    [213 /* OXEYE_DAISY */, "oxeye_daisy", "Oxeye Daisy"],
    [214 /* BROWN_MUSHROOM */, "brown_mushroom", "Brown Mushroom"],
    [215 /* RED_MUSHROOM */, "red_mushroom", "Red Mushroom"]
  ]) {
    blockDef({
      id,
      name,
      label,
      hardness: 0,
      sound: "grass",
      solid: false,
      opaque: false,
      occludes: false,
      faces: { top: name, bottom: name, sides: name }
    });
  }
  blockDef({
    id: 216 /* LANTERN */,
    name: "lantern",
    label: "Lantern",
    hardness: 1.5,
    tool: "pickaxe",
    sound: "stone",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "lantern", bottom: "lantern", sides: "lantern" }
  });
  blockDef({
    id: 217 /* GLASS_PANE */,
    name: "glass_pane",
    label: "Glass Pane",
    hardness: 0.3,
    sound: "glass",
    opaque: false,
    occludes: false,
    drop: null,
    faces: { top: "glass_pane_top", bottom: "glass_pane_top", sides: "glass" }
  });
  blockDef({
    id: 218 /* OAK_FENCE */,
    name: "oak_fence",
    label: "Oak Fence",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    opaque: false,
    occludes: false,
    faces: { top: "planks", bottom: "planks", sides: "planks" }
  });
  blockDef({
    id: 219 /* FENCE_GATE */,
    name: "oak_fence_gate",
    label: "Oak Fence Gate",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    opaque: false,
    occludes: false,
    faces: { top: "planks", bottom: "planks", sides: "planks" }
  });
  for (const [fence, gate, stem, label] of [
    [264 /* CRIMSON_FENCE */, 266 /* CRIMSON_FENCE_GATE */, "crimson", "Crimson"],
    [265 /* WARPED_FENCE */, 267 /* WARPED_FENCE_GATE */, "warped", "Warped"]
  ]) {
    const t2 = `${stem}_planks`;
    blockDef({
      id: fence,
      name: `${stem}_fence`,
      label: `${label} Fence`,
      hardness: 2,
      tool: "axe",
      sound: "wood",
      opaque: false,
      occludes: false,
      faces: { top: t2, bottom: t2, sides: t2 }
    });
    blockDef({
      id: gate,
      name: `${stem}_fence_gate`,
      label: `${label} Fence Gate`,
      hardness: 2,
      tool: "axe",
      sound: "wood",
      opaque: false,
      occludes: false,
      faces: { top: t2, bottom: t2, sides: t2 }
    });
  }
  var FENCE_IDS = /* @__PURE__ */ new Set([218 /* OAK_FENCE */, 264 /* CRIMSON_FENCE */, 265 /* WARPED_FENCE */]);
  var GATE_IDS = /* @__PURE__ */ new Set([219 /* FENCE_GATE */, 266 /* CRIMSON_FENCE_GATE */, 267 /* WARPED_FENCE_GATE */]);
  var SLAB_KINDS = [
    [220 /* COBBLE_SLAB */, 227 /* COBBLE_STAIRS */, 4 /* COBBLE */, "cobble", "cobble", "Cobblestone", "pickaxe"],
    [221 /* STONE_SLAB */, 0, 94 /* SMOOTH_STONE */, "smooth_stone", "smooth_stone_slab_side", "Smooth Stone", "pickaxe"],
    [222 /* OAK_SLAB */, 226 /* OAK_STAIRS */, 7 /* PLANKS */, "planks", "planks", "Oak", "axe"],
    [223 /* STONE_BRICK_SLAB */, 228 /* STONE_BRICK_STAIRS */, 22 /* STONE_BRICKS */, "stone_bricks", "stone_bricks", "Stone Brick", "pickaxe"],
    [224 /* BRICK_SLAB */, 229 /* BRICK_STAIRS */, 84 /* BRICKS */, "bricks", "bricks", "Brick", "pickaxe"],
    [225 /* SANDSTONE_SLAB */, 0, 21 /* SANDSTONE */, "sandstone_top", "sandstone_side", "Sandstone", "pickaxe"],
    [260 /* CRIMSON_SLAB */, 262 /* CRIMSON_STAIRS */, 258 /* CRIMSON_PLANKS */, "crimson_planks", "crimson_planks", "Crimson", "axe"],
    [261 /* WARPED_SLAB */, 263 /* WARPED_STAIRS */, 259 /* WARPED_PLANKS */, "warped_planks", "warped_planks", "Warped", "axe"]
  ];
  for (const [slab, stairs, , top, side, label, tool] of SLAB_KINDS) {
    const wood = tool === "axe";
    const netherWood = label === "Crimson" || label === "Warped";
    const common = {
      hardness: 2,
      tool,
      minTier: wood ? void 0 : 2,
      sound: wood ? "wood" : "stone",
      opaque: false,
      occludes: false,
      ...wood && !netherWood ? { fuel: 7 } : {}
    };
    blockDef({
      id: slab,
      name: `${label.toLowerCase().replace(/ /g, "_")}_slab`,
      label: `${label} Slab`,
      ...common,
      faces: { top, bottom: top, sides: side }
    });
    if (stairs) {
      blockDef({
        id: stairs,
        name: `${label.toLowerCase().replace(/ /g, "_")}_stairs`,
        label: `${label} Stairs`,
        ...common,
        faces: { top, bottom: top, sides: side }
      });
    }
  }
  blockDef({
    id: 230 /* ANVIL */,
    name: "anvil",
    label: "Anvil",
    hardness: 5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    opaque: false,
    occludes: false,
    faces: { top: "anvil_top", bottom: "anvil", sides: "anvil" }
  });
  blockDef({
    id: 231 /* ENCHANTING_TABLE */,
    name: "enchanting_table",
    label: "Enchanting Table",
    hardness: 5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    opaque: false,
    occludes: false,
    faces: { top: "enchanting_table_top", bottom: "obsidian", sides: "enchanting_table_side" }
  });
  blockDef({
    id: 232 /* BARREL */,
    name: "barrel",
    label: "Barrel",
    hardness: 2.5,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    faces: { top: "barrel_top", bottom: "barrel_bottom", sides: "barrel_side" }
  });
  blockDef({
    id: 233 /* CAMPFIRE */,
    name: "campfire",
    label: "Campfire",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    opaque: false,
    occludes: false,
    faces: { top: "campfire_log", bottom: "campfire_log", sides: "campfire_log" },
    drop: { id: 101 /* COAL */, min: 1, max: 2 }
  });
  blockDef({
    id: 234 /* CAKE */,
    name: "cake",
    label: "Cake",
    hardness: 0.5,
    sound: "grass",
    stack: 1,
    opaque: false,
    occludes: false,
    drop: null,
    faces: { top: "cake_top", bottom: "cake_bottom", sides: "cake_side" }
  });
  blockDef({
    id: 235 /* FLOWER_POT */,
    name: "flower_pot",
    label: "Flower Pot",
    hardness: 0,
    sound: "stone",
    opaque: false,
    occludes: false,
    faces: { top: "flower_pot", bottom: "flower_pot", sides: "flower_pot" }
  });
  blockDef({
    id: 236 /* COMPOSTER */,
    name: "composter",
    label: "Composter",
    hardness: 0.6,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    opaque: false,
    occludes: false,
    faces: { top: "composter_top", bottom: "composter_bottom", sides: "composter_side" }
  });
  itemDef({ id: 300 /* CLAY_BALL */, name: "clay_ball", label: "Clay Ball", sprite: "clay_ball" });
  itemDef({ id: 301 /* BRICK */, name: "brick", label: "Brick", sprite: "brick" });
  itemDef({ id: 302 /* SNOWBALL */, name: "snowball", label: "Snowball", sprite: "snowball", stack: 16 });
  itemDef({ id: 303 /* SUGAR */, name: "sugar", label: "Sugar", sprite: "sugar" });
  itemDef({ id: 304 /* COOKIE */, name: "cookie", label: "Cookie", sprite: "cookie", food: 2, sat: 0.4 });
  itemDef({ id: 305 /* PUMPKIN_PIE */, name: "pumpkin_pie", label: "Pumpkin Pie", sprite: "pumpkin_pie", food: 8, sat: 4.8 });
  itemDef({ id: 306 /* MELON_SLICE */, name: "melon_slice", label: "Melon Slice", sprite: "melon_slice", food: 2, sat: 1.2 });
  itemDef({ id: 307 /* PUMPKIN_SEEDS */, name: "pumpkin_seeds", label: "Pumpkin Seeds", sprite: "pumpkin_seeds" });
  itemDef({ id: 308 /* MELON_SEEDS */, name: "melon_seeds", label: "Melon Seeds", sprite: "melon_seeds" });
  itemDef({ id: 309 /* MUSHROOM_STEW */, name: "mushroom_stew", label: "Mushroom Stew", sprite: "mushroom_stew", food: 6, sat: 7.2, stack: 1 });
  itemDef({ id: 333 /* GLISTERING_MELON */, name: "glistering_melon_slice", label: "Glistering Melon Slice", sprite: "glistering_melon" });
  itemDef({ id: 310 /* GLASS_BOTTLE */, name: "glass_bottle", label: "Glass Bottle", sprite: "glass_bottle", stack: 16 });
  itemDef({ id: 311 /* WATER_BOTTLE */, name: "water_bottle", label: "Water Bottle", sprite: "water_bottle", stack: 1, alwaysEdible: true });
  itemDef({ id: 334 /* EXPERIENCE_BOTTLE */, name: "experience_bottle", label: "Bottle o' Enchanting", sprite: "experience_bottle", alwaysEdible: true });
  var POTIONS = [
    [312 /* POTION_HEALING */, "healing", "Potion of Healing", "#f82423"],
    [313 /* POTION_SWIFTNESS */, "swiftness", "Potion of Swiftness", "#7cafc6"],
    [314 /* POTION_NIGHT_VISION */, "night_vision", "Potion of Night Vision", "#1f1fa1"],
    [315 /* POTION_WATER_BREATHING */, "water_breathing", "Potion of Water Breathing", "#2e5299"],
    [316 /* POTION_FIRE_RESISTANCE */, "fire_resistance", "Potion of Fire Resistance", "#e49a3a"],
    [317 /* POTION_STRENGTH */, "strength", "Potion of Strength", "#932423"],
    [318 /* POTION_LEAPING */, "leaping", "Potion of Leaping", "#22ff4c"],
    [319 /* POTION_REGENERATION */, "regeneration", "Potion of Regeneration", "#cd5cab"]
  ];
  for (const [id, stem, label] of POTIONS) {
    itemDef({ id, name: `potion_${stem}`, label, sprite: `potion_${stem}`, stack: 1, alwaysEdible: true });
  }
  itemDef({ id: 328 /* MAP */, name: "map", label: "Explorer Map", sprite: "map", stack: 1 });
  itemDef({ id: 329 /* RECOVERY_COMPASS */, name: "recovery_compass", label: "Recovery Compass", sprite: "recovery_compass", stack: 1 });
  itemDef({
    id: 330 /* GLIDER */,
    name: "glider",
    label: "Glider",
    sprite: "glider",
    stack: 1,
    durability: 432,
    armor: { slot: ARMOR_CHEST, points: 0 }
  });
  itemDef({ id: 331 /* FIREWORK_ROCKET */, name: "firework_rocket", label: "Firework Rocket", sprite: "firework_rocket" });
  itemDef({ id: 332 /* WARP_PEARL */, name: "warp_pearl", label: "Warp Pearl", sprite: "warp_pearl", stack: 16 });
  itemDef({ id: 350 /* BLAZE_ROD */, name: "blaze_rod", label: "Blaze Rod", sprite: "blaze_rod", fuel: 120 });
  itemDef({ id: 351 /* BLAZE_POWDER */, name: "blaze_powder", label: "Blaze Powder", sprite: "blaze_powder" });
  itemDef({ id: 352 /* MAGMA_CREAM */, name: "magma_cream", label: "Magma Cream", sprite: "magma_cream" });
  itemDef({ id: 353 /* GOLD_NUGGET */, name: "gold_nugget", label: "Gold Nugget", sprite: "gold_nugget" });
  itemDef({ id: 354 /* GHAST_TEAR */, name: "ghast_tear", label: "Ghast Tear", sprite: "ghast_tear" });
  itemDef({ id: 355 /* WITHER_SKULL */, name: "wither_skeleton_skull", label: "Wither Skeleton Skull", sprite: "wither_skull" });
  var SLAB_IDS = new Set(SLAB_KINDS.map((k) => k[0]));
  var STAIR_IDS = new Set(SLAB_KINDS.map((k) => k[1]).filter((id) => id !== 0));
  var SHAPED = /* @__PURE__ */ new Set([
    ...SLAB_IDS,
    ...STAIR_IDS,
    216 /* LANTERN */,
    217 /* GLASS_PANE */,
    ...FENCE_IDS,
    ...GATE_IDS,
    230 /* ANVIL */,
    231 /* ENCHANTING_TABLE */,
    233 /* CAMPFIRE */,
    234 /* CAKE */,
    235 /* FLOWER_POT */,
    236 /* COMPOSTER */,
    61 /* JACK_O_LANTERN */
  ]);
  var META_BLOCKS = /* @__PURE__ */ new Set([...SHAPED]);
  var P16 = 1 / 16;
  function def(id) {
    const d2 = DEFS.get(id);
    if (!d2) throw new Error(`Unknown id ${id}`);
    return d2;
  }
  var CAPTURABLE = /* @__PURE__ */ new Set([
    "zombie",
    "skeleton",
    "spider",
    "creeper",
    "cinderling",
    "ashstalker",
    "emberghast",
    "phantom",
    "piglin",
    "zombified_piglin",
    "hoglin",
    "blaze",
    "wither_skeleton",
    "magma_cube",
    ...NEW_CAPTURABLE
  ]);
  var ID_LIMIT = 4096;
  var OPAQUE_LUT = new Uint8Array(ID_LIMIT);
  var OCCLUDE_LUT = new Uint8Array(ID_LIMIT);
  for (const d2 of DEFS.values()) {
    if (d2.block && d2.opaque) OPAQUE_LUT[d2.id] = 1;
    if (d2.id !== 0 /* AIR */ && d2.occludes) OCCLUDE_LUT[d2.id] = 1;
  }
  var GRAVITY_BLOCKS = /* @__PURE__ */ new Set([5 /* SAND */, 20 /* GRAVEL */]);
  var CROSS_BLOCKS = /* @__PURE__ */ new Set([
    35 /* POPPY */,
    36 /* DANDELION */,
    37 /* TALL_GRASS */,
    39 /* SUGAR_CANE */,
    42 /* WHEAT_0 */,
    43 /* WHEAT_1 */,
    44 /* WHEAT_2 */,
    45 /* SAPLING */,
    51 /* CARROT_0 */,
    52 /* CARROT_1 */,
    53 /* CARROT_2 */,
    54 /* POTATO_0 */,
    55 /* POTATO_1 */,
    56 /* POTATO_2 */,
    57 /* BEETROOT_0 */,
    58 /* BEETROOT_1 */,
    59 /* BEETROOT_2 */,
    99 /* FIRE */,
    211 /* CORNFLOWER */,
    212 /* ALLIUM */,
    213 /* OXEYE_DAISY */,
    214 /* BROWN_MUSHROOM */,
    215 /* RED_MUSHROOM */,
    201 /* PUMPKIN_STEM */,
    202 /* MELON_STEM */
  ]);
  var FLAMMABLE = new Map([
    [7 /* PLANKS */, { burn: 20, catch: 5 }],
    [6 /* LOG */, { burn: 5, catch: 5 }],
    [31 /* BIRCH_LOG */, { burn: 5, catch: 5 }],
    [32 /* SPRUCE_LOG */, { burn: 5, catch: 5 }],
    [80 /* JUNGLE_LOG */, { burn: 5, catch: 5 }],
    [8 /* LEAVES */, { burn: 60, catch: 30 }],
    [33 /* BIRCH_LEAVES */, { burn: 60, catch: 30 }],
    [34 /* SPRUCE_LEAVES */, { burn: 60, catch: 30 }],
    [81 /* JUNGLE_LEAVES */, { burn: 60, catch: 30 }],
    [23 /* WOOL */, { burn: 60, catch: 30 }],
    [11 /* TABLE */, { burn: 20, catch: 5 }],
    [48 /* LADDER */, { burn: 20, catch: 5 }],
    [49 /* TRAPDOOR */, { burn: 20, catch: 5 }],
    [27 /* TNT */, { burn: 100, catch: 15 }],
    [37 /* TALL_GRASS */, { burn: 100, catch: 60 }],
    [35 /* POPPY */, { burn: 100, catch: 60 }],
    [36 /* DANDELION */, { burn: 100, catch: 60 }],
    [45 /* SAPLING */, { burn: 100, catch: 60 }],
    [98 /* BOOKSHELF */, { burn: 30, catch: 20 }],
    [97 /* HAY_BALE */, { burn: 60, catch: 20 }],
    [96 /* COAL_BLOCK */, { burn: 5, catch: 5 }],
    [218 /* OAK_FENCE */, { burn: 20, catch: 5 }],
    [219 /* FENCE_GATE */, { burn: 20, catch: 5 }],
    [222 /* OAK_SLAB */, { burn: 20, catch: 5 }],
    [226 /* OAK_STAIRS */, { burn: 20, catch: 5 }],
    [232 /* BARREL */, { burn: 20, catch: 5 }],
    [236 /* COMPOSTER */, { burn: 20, catch: 5 }],
    [211 /* CORNFLOWER */, { burn: 100, catch: 60 }],
    [212 /* ALLIUM */, { burn: 100, catch: 60 }],
    [213 /* OXEYE_DAISY */, { burn: 100, catch: 60 }],
    ...WOOL_COLORS.map(([id]) => [id, { burn: 60, catch: 30 }])
  ]);
  var FLOOR_BLOCKS = /* @__PURE__ */ new Set([
    29 /* TORCH */,
    35 /* POPPY */,
    36 /* DANDELION */,
    37 /* TALL_GRASS */,
    39 /* SUGAR_CANE */,
    38 /* CACTUS */,
    42 /* WHEAT_0 */,
    43 /* WHEAT_1 */,
    44 /* WHEAT_2 */,
    45 /* SAPLING */,
    51 /* CARROT_0 */,
    52 /* CARROT_1 */,
    53 /* CARROT_2 */,
    54 /* POTATO_0 */,
    55 /* POTATO_1 */,
    56 /* POTATO_2 */,
    57 /* BEETROOT_0 */,
    58 /* BEETROOT_1 */,
    59 /* BEETROOT_2 */,
    68 /* REDSTONE_WIRE */,
    76 /* PRESSURE_PLATE */,
    211 /* CORNFLOWER */,
    212 /* ALLIUM */,
    213 /* OXEYE_DAISY */,
    214 /* BROWN_MUSHROOM */,
    215 /* RED_MUSHROOM */,
    201 /* PUMPKIN_STEM */,
    202 /* MELON_STEM */,
    234 /* CAKE */,
    235 /* FLOWER_POT */
  ]);
  var SELF_STACKING = /* @__PURE__ */ new Set([39 /* SUGAR_CANE */, 38 /* CACTUS */]);
  var TINTED_TILES = /* @__PURE__ */ new Set([
    "grass_top",
    "leaves",
    "birch_leaves",
    "tall_grass",
    "carrot_0",
    "carrot_1",
    "potato_0",
    "potato_1"
  ]);
  var LEAF_BLOCKS = /* @__PURE__ */ new Set([8 /* LEAVES */, 33 /* BIRCH_LEAVES */, 34 /* SPRUCE_LEAVES */, 81 /* JUNGLE_LEAVES */]);
  var PLACEABLE = [
    1 /* GRASS */,
    2 /* DIRT */,
    3 /* STONE */,
    4 /* COBBLE */,
    5 /* SAND */,
    20 /* GRAVEL */,
    6 /* LOG */,
    31 /* BIRCH_LOG */,
    32 /* SPRUCE_LOG */,
    80 /* JUNGLE_LOG */,
    7 /* PLANKS */,
    8 /* LEAVES */,
    33 /* BIRCH_LEAVES */,
    34 /* SPRUCE_LEAVES */,
    81 /* JUNGLE_LEAVES */,
    9 /* GLASS */,
    11 /* TABLE */,
    12 /* FURNACE */,
    30 /* CHEST */,
    29 /* TORCH */,
    28 /* BED */,
    27 /* TNT */,
    21 /* SANDSTONE */,
    22 /* STONE_BRICKS */,
    23 /* WOOL */,
    14 /* SNOW_GRASS */,
    35 /* POPPY */,
    36 /* DANDELION */,
    37 /* TALL_GRASS */,
    38 /* CACTUS */,
    39 /* SUGAR_CANE */,
    45 /* SAPLING */,
    41 /* FARMLAND */,
    16 /* COAL_ORE */,
    17 /* IRON_ORE */,
    18 /* GOLD_ORE */,
    19 /* DIAMOND_ORE */,
    83 /* AMETHYST_ORE */,
    24 /* IRON_BLOCK */,
    25 /* GOLD_BLOCK */,
    26 /* DIAMOND_BLOCK */,
    15 /* BEDROCK */,
    48 /* LADDER */,
    49 /* TRAPDOOR */,
    62 /* OBSIDIAN */,
    63 /* PORTAL */,
    64 /* NETHERRACK */,
    65 /* GLOWSTONE */,
    66 /* SOUL_SAND */,
    67 /* QUARTZ_ORE */,
    78 /* MAGMA */,
    79 /* NETHER_BRICKS */,
    68 /* REDSTONE_WIRE */,
    69 /* REDSTONE_LAMP */,
    71 /* LEVER */,
    72 /* WOODEN_BUTTON */,
    73 /* STONE_BUTTON */,
    74 /* PISTON */,
    75 /* STICKY_PISTON */,
    76 /* PRESSURE_PLATE */,
    98 /* BOOKSHELF */,
    97 /* HAY_BALE */,
    96 /* COAL_BLOCK */,
    95 /* QUARTZ_BLOCK */,
    94 /* SMOOTH_STONE */,
    50 /* EMERALD_BLOCK */,
    // building + decoration pass
    84 /* BRICKS */,
    85 /* CLAY */,
    86 /* MOSSY_COBBLE */,
    87 /* MOSSY_STONE_BRICKS */,
    88 /* CRACKED_STONE_BRICKS */,
    237 /* CHISELED_STONE_BRICKS */,
    92 /* TERRACOTTA */,
    89 /* SNOW_BLOCK */,
    90 /* ICE */,
    91 /* PACKED_ICE */,
    220 /* COBBLE_SLAB */,
    221 /* STONE_SLAB */,
    222 /* OAK_SLAB */,
    223 /* STONE_BRICK_SLAB */,
    224 /* BRICK_SLAB */,
    225 /* SANDSTONE_SLAB */,
    226 /* OAK_STAIRS */,
    227 /* COBBLE_STAIRS */,
    228 /* STONE_BRICK_STAIRS */,
    229 /* BRICK_STAIRS */,
    218 /* OAK_FENCE */,
    219 /* FENCE_GATE */,
    217 /* GLASS_PANE */,
    216 /* LANTERN */,
    203 /* RED_WOOL */,
    204 /* ORANGE_WOOL */,
    205 /* YELLOW_WOOL */,
    206 /* LIME_WOOL */,
    207 /* CYAN_WOOL */,
    208 /* BLUE_WOOL */,
    209 /* PURPLE_WOOL */,
    210 /* BLACK_WOOL */,
    93 /* PUMPKIN */,
    61 /* JACK_O_LANTERN */,
    200 /* MELON */,
    211 /* CORNFLOWER */,
    212 /* ALLIUM */,
    213 /* OXEYE_DAISY */,
    214 /* BROWN_MUSHROOM */,
    215 /* RED_MUSHROOM */,
    232 /* BARREL */,
    233 /* CAMPFIRE */,
    230 /* ANVIL */,
    231 /* ENCHANTING_TABLE */,
    236 /* COMPOSTER */,
    235 /* FLOWER_POT */,
    234 /* CAKE */
  ];
  var CREATIVE_ITEMS = [
    ...PLACEABLE,
    100 /* STICK */,
    101 /* COAL */,
    114 /* IRON_INGOT */,
    115 /* GOLD_INGOT */,
    116 /* DIAMOND */,
    117 /* FLINT */,
    118 /* FEATHER */,
    119 /* STRING */,
    120 /* GUNPOWDER */,
    127 /* ARROW */,
    128 /* BOW */,
    102 /* WOOD_PICK */,
    103 /* WOOD_AXE */,
    104 /* WOOD_SHOVEL */,
    105 /* WOOD_SWORD */,
    106 /* STONE_PICK */,
    107 /* STONE_AXE */,
    108 /* STONE_SHOVEL */,
    109 /* STONE_SWORD */,
    129 /* IRON_PICK */,
    130 /* IRON_AXE */,
    131 /* IRON_SHOVEL */,
    132 /* IRON_SWORD */,
    133 /* DIAMOND_PICK */,
    134 /* DIAMOND_AXE */,
    135 /* DIAMOND_SHOVEL */,
    136 /* DIAMOND_SWORD */,
    110 /* PORKCHOP */,
    111 /* COOKED_PORKCHOP */,
    112 /* CHICKEN */,
    113 /* COOKED_CHICKEN */,
    121 /* MUTTON */,
    122 /* COOKED_MUTTON */,
    123 /* BEEF */,
    124 /* COOKED_BEEF */,
    125 /* ROTTEN_FLESH */,
    126 /* APPLE */,
    137 /* SEEDS */,
    138 /* WHEAT */,
    139 /* BREAD */,
    149 /* CARROT */,
    150 /* POTATO */,
    151 /* BAKED_POTATO */,
    152 /* BEETROOT */,
    153 /* BEETROOT_SEEDS */,
    154 /* BOWL */,
    155 /* BEETROOT_SOUP */,
    156 /* VEGETABLE_STEW */,
    157 /* GOLDEN_CARROT */,
    140 /* HOE */,
    141 /* WOOD_DOOR */,
    142 /* BONE */,
    158 /* BONE_MEAL */,
    143 /* EMERALD */,
    144 /* FISHING_ROD */,
    145 /* RAW_FISH */,
    146 /* COOKED_FISH */,
    147 /* COMPASS */,
    148 /* CLOCK */,
    159 /* LEATHER */,
    160 /* SADDLE */,
    161 /* HORSE_ARMOR */,
    162 /* LEATHER_HELMET */,
    163 /* LEATHER_CHEST */,
    164 /* LEATHER_LEGS */,
    165 /* LEATHER_BOOTS */,
    166 /* IRON_HELMET */,
    167 /* IRON_CHEST */,
    168 /* IRON_LEGS */,
    169 /* IRON_BOOTS */,
    170 /* DIAMOND_HELMET */,
    171 /* DIAMOND_CHEST */,
    172 /* DIAMOND_LEGS */,
    173 /* DIAMOND_BOOTS */,
    174 /* BUCKET */,
    175 /* WATER_BUCKET */,
    176 /* LAVA_BUCKET */,
    177 /* FLINT_AND_STEEL */,
    178 /* QUARTZ */,
    179 /* REDSTONE */,
    180 /* NETHER_BRICK */,
    181 /* AMETHYST */,
    182 /* MOB_CATCHER */,
    185 /* GOLD_PICK */,
    186 /* GOLD_AXE */,
    187 /* GOLD_SHOVEL */,
    188 /* GOLD_SWORD */,
    189 /* GOLD_HELMET */,
    190 /* GOLD_CHEST */,
    191 /* GOLD_LEGS */,
    192 /* GOLD_BOOTS */,
    184 /* SHEARS */,
    196 /* SHIELD */,
    197 /* SPYGLASS */,
    195 /* MILK_BUCKET */,
    193 /* GOLDEN_APPLE */,
    194 /* ENCHANTED_GOLDEN_APPLE */,
    198 /* PAPER */,
    199 /* BOOK */,
    // building + decoration pass
    300 /* CLAY_BALL */,
    301 /* BRICK */,
    302 /* SNOWBALL */,
    303 /* SUGAR */,
    304 /* COOKIE */,
    305 /* PUMPKIN_PIE */,
    306 /* MELON_SLICE */,
    333 /* GLISTERING_MELON */,
    307 /* PUMPKIN_SEEDS */,
    308 /* MELON_SEEDS */,
    309 /* MUSHROOM_STEW */,
    320 /* RED_DYE */,
    321 /* ORANGE_DYE */,
    322 /* YELLOW_DYE */,
    323 /* LIME_DYE */,
    324 /* CYAN_DYE */,
    325 /* BLUE_DYE */,
    326 /* PURPLE_DYE */,
    327 /* BLACK_DYE */,
    310 /* GLASS_BOTTLE */,
    311 /* WATER_BOTTLE */,
    312 /* POTION_HEALING */,
    313 /* POTION_SWIFTNESS */,
    314 /* POTION_NIGHT_VISION */,
    315 /* POTION_WATER_BREATHING */,
    316 /* POTION_FIRE_RESISTANCE */,
    317 /* POTION_STRENGTH */,
    318 /* POTION_LEAPING */,
    319 /* POTION_REGENERATION */,
    334 /* EXPERIENCE_BOTTLE */,
    328 /* MAP */,
    329 /* RECOVERY_COMPASS */,
    330 /* GLIDER */,
    331 /* FIREWORK_ROCKET */,
    332 /* WARP_PEARL */
  ];
  CREATIVE_ITEMS.push(350 /* BLAZE_ROD */, 351 /* BLAZE_POWDER */, 352 /* MAGMA_CREAM */, 353 /* GOLD_NUGGET */, 354 /* GHAST_TEAR */, 355 /* WITHER_SKULL */);
  blockDef({
    id: 238 /* CRIMSON_NYLIUM */,
    name: "crimson_nylium",
    label: "Crimson Nylium",
    hardness: 0.4,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "crimson_nylium_top", bottom: "netherrack", sides: "crimson_nylium_side" },
    drop: { id: 64 /* NETHERRACK */, min: 1, max: 1 }
  });
  blockDef({
    id: 239 /* WARPED_NYLIUM */,
    name: "warped_nylium",
    label: "Warped Nylium",
    hardness: 0.4,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "warped_nylium_top", bottom: "netherrack", sides: "warped_nylium_side" },
    drop: { id: 64 /* NETHERRACK */, min: 1, max: 1 }
  });
  blockDef({
    id: 240 /* CRIMSON_STEM */,
    name: "crimson_stem",
    label: "Crimson Stem",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    faces: { top: "crimson_stem_top", bottom: "crimson_stem_top", sides: "crimson_stem_side" }
  });
  blockDef({
    id: 241 /* WARPED_STEM */,
    name: "warped_stem",
    label: "Warped Stem",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    faces: { top: "warped_stem_top", bottom: "warped_stem_top", sides: "warped_stem_side" }
  });
  blockDef({
    id: 242 /* NETHER_WART_BLOCK */,
    name: "nether_wart_block",
    label: "Nether Wart Block",
    hardness: 1,
    tool: "hoe",
    sound: "grass",
    faces: { top: "nether_wart_block", bottom: "nether_wart_block", sides: "nether_wart_block" }
  });
  blockDef({
    id: 243 /* WARPED_WART_BLOCK */,
    name: "warped_wart_block",
    label: "Warped Wart Block",
    hardness: 1,
    tool: "hoe",
    sound: "grass",
    faces: { top: "warped_wart_block", bottom: "warped_wart_block", sides: "warped_wart_block" }
  });
  blockDef({
    id: 244 /* SHROOMLIGHT */,
    name: "shroomlight",
    label: "Shroomlight",
    hardness: 1,
    tool: "hoe",
    sound: "grass",
    faces: { top: "shroomlight", bottom: "shroomlight", sides: "shroomlight" }
  });
  blockDef({
    id: 245 /* BASALT */,
    name: "basalt",
    label: "Basalt",
    hardness: 1.25,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "basalt_top", bottom: "basalt_top", sides: "basalt_side" }
  });
  blockDef({
    id: 246 /* BLACKSTONE */,
    name: "blackstone",
    label: "Blackstone",
    hardness: 1.5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "blackstone_top", bottom: "blackstone_top", sides: "blackstone" }
  });
  blockDef({
    id: 247 /* SOUL_SOIL */,
    name: "soul_soil",
    label: "Soul Soil",
    hardness: 0.5,
    tool: "shovel",
    sound: "sand",
    faces: { top: "soul_soil", bottom: "soul_soil", sides: "soul_soil" }
  });
  blockDef({
    // drops gold nuggets once they exist (resolved lazily below), else the odd ingot
    id: 248 /* NETHER_GOLD_ORE */,
    name: "nether_gold_ore",
    label: "Nether Gold Ore",
    hardness: 3,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "nether_gold_ore", bottom: "nether_gold_ore", sides: "nether_gold_ore" }
  });
  blockDef({
    id: 249 /* ANCIENT_DEBRIS */,
    name: "ancient_debris",
    label: "Ancient Debris",
    hardness: 30,
    tool: "pickaxe",
    minTier: 8,
    sound: "stone",
    faces: { top: "ancient_debris_top", bottom: "ancient_debris_top", sides: "ancient_debris_side" }
  });
  blockDef({
    id: 250 /* CRIMSON_ROOTS */,
    name: "crimson_roots",
    label: "Crimson Roots",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "crimson_roots", bottom: "crimson_roots", sides: "crimson_roots" }
  });
  blockDef({
    id: 251 /* WARPED_ROOTS */,
    name: "warped_roots",
    label: "Warped Roots",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "warped_roots", bottom: "warped_roots", sides: "warped_roots" }
  });
  blockDef({
    id: 258 /* CRIMSON_PLANKS */,
    name: "crimson_planks",
    label: "Crimson Planks",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    faces: { top: "crimson_planks", bottom: "crimson_planks", sides: "crimson_planks" }
  });
  blockDef({
    id: 259 /* WARPED_PLANKS */,
    name: "warped_planks",
    label: "Warped Planks",
    hardness: 2,
    tool: "axe",
    sound: "wood",
    faces: { top: "warped_planks", bottom: "warped_planks", sides: "warped_planks" }
  });
  blockDef({
    id: 256 /* WEEPING_VINES */,
    name: "weeping_vines",
    label: "Weeping Vines",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    drop: null,
    faces: { top: "weeping_vines_tip", bottom: "weeping_vines_tip", sides: "weeping_vines_tip" }
  });
  blockDef({
    id: 257 /* TWISTING_VINES */,
    name: "twisting_vines",
    label: "Twisting Vines",
    hardness: 0,
    sound: "grass",
    solid: false,
    opaque: false,
    occludes: false,
    drop: null,
    faces: { top: "twisting_vines_tip", bottom: "twisting_vines_tip", sides: "twisting_vines_tip" }
  });
  for (const [lower, upper, trap, item2, stem, label] of [
    [268 /* CRIMSON_DOOR_LOWER */, 269 /* CRIMSON_DOOR_UPPER */, 272 /* CRIMSON_TRAPDOOR */, 390 /* CRIMSON_DOOR */, "crimson", "Crimson"],
    [270 /* WARPED_DOOR_LOWER */, 271 /* WARPED_DOOR_UPPER */, 273 /* WARPED_TRAPDOOR */, 391 /* WARPED_DOOR */, "warped", "Warped"]
  ]) {
    const planks = `${stem}_planks`;
    blockDef({
      id: lower,
      name: `${stem}_door_bottom`,
      label: `${label} Door`,
      hardness: 1,
      tool: "axe",
      sound: "wood",
      solid: false,
      opaque: false,
      occludes: false,
      drop: { id: item2, min: 1, max: 1 },
      faces: { top: planks, bottom: planks, sides: `${stem}_door_lower`, front: `${stem}_door_lower` }
    });
    blockDef({
      id: upper,
      name: `${stem}_door_top`,
      label: `${label} Door`,
      hardness: 1,
      tool: "axe",
      sound: "wood",
      solid: false,
      opaque: false,
      occludes: false,
      drop: null,
      faces: { top: planks, bottom: planks, sides: `${stem}_door_upper`, front: `${stem}_door_upper` }
    });
    blockDef({
      id: trap,
      name: `${stem}_trapdoor`,
      label: `${label} Trapdoor`,
      hardness: 1,
      tool: "axe",
      sound: "wood",
      solid: false,
      opaque: false,
      occludes: false,
      faces: { top: `${stem}_trapdoor`, bottom: `${stem}_trapdoor`, sides: `${stem}_trapdoor` }
    });
    itemDef({ id: item2, name: `${stem}_door`, label: `${label} Door`, sprite: `${stem}_door` });
  }
  blockDef({
    id: 274 /* IRON_DOOR_LOWER */,
    name: "iron_door_bottom",
    label: "Iron Door",
    hardness: 5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    solid: false,
    opaque: false,
    occludes: false,
    drop: { id: 392 /* IRON_DOOR */, min: 1, max: 1 },
    faces: { top: "iron_block", bottom: "iron_block", sides: "iron_door_lower", front: "iron_door_lower" }
  });
  blockDef({
    id: 275 /* IRON_DOOR_UPPER */,
    name: "iron_door_top",
    label: "Iron Door",
    hardness: 5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    solid: false,
    opaque: false,
    occludes: false,
    drop: null,
    faces: { top: "iron_block", bottom: "iron_block", sides: "iron_door_upper", front: "iron_door_upper" }
  });
  blockDef({
    id: 276 /* IRON_TRAPDOOR */,
    name: "iron_trapdoor",
    label: "Iron Trapdoor",
    hardness: 5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "iron_trapdoor", bottom: "iron_trapdoor", sides: "iron_trapdoor" }
  });
  itemDef({ id: 392 /* IRON_DOOR */, name: "iron_door", label: "Iron Door", sprite: "iron_door" });
  var DOOR_KINDS = [
    [46 /* DOOR_LOWER */, 47 /* DOOR_UPPER */, 141 /* WOOD_DOOR */],
    [268 /* CRIMSON_DOOR_LOWER */, 269 /* CRIMSON_DOOR_UPPER */, 390 /* CRIMSON_DOOR */],
    [270 /* WARPED_DOOR_LOWER */, 271 /* WARPED_DOOR_UPPER */, 391 /* WARPED_DOOR */],
    [274 /* IRON_DOOR_LOWER */, 275 /* IRON_DOOR_UPPER */, 392 /* IRON_DOOR */]
  ];
  var DOOR_LOWERS = new Set(DOOR_KINDS.map((k) => k[0]));
  var DOOR_UPPERS = new Set(DOOR_KINDS.map((k) => k[1]));
  var DOOR_IDS = /* @__PURE__ */ new Set([...DOOR_LOWERS, ...DOOR_UPPERS]);
  var DOOR_ITEMS = new Set(DOOR_KINDS.map((k) => k[2]));
  var TRAPDOOR_IDS = /* @__PURE__ */ new Set([49 /* TRAPDOOR */, 272 /* CRIMSON_TRAPDOOR */, 273 /* WARPED_TRAPDOOR */, 276 /* IRON_TRAPDOOR */]);
  var DOOR_INSET = 1 / 128;
  var DOOR_THICK = 3 / 16;
  var TRAPDOOR_THICK = 3 / 16;
  var NETHER_BLOCKS = [
    238 /* CRIMSON_NYLIUM */,
    239 /* WARPED_NYLIUM */,
    240 /* CRIMSON_STEM */,
    241 /* WARPED_STEM */,
    242 /* NETHER_WART_BLOCK */,
    243 /* WARPED_WART_BLOCK */,
    244 /* SHROOMLIGHT */,
    245 /* BASALT */,
    246 /* BLACKSTONE */,
    247 /* SOUL_SOIL */,
    248 /* NETHER_GOLD_ORE */,
    249 /* ANCIENT_DEBRIS */,
    250 /* CRIMSON_ROOTS */,
    251 /* WARPED_ROOTS */,
    256 /* WEEPING_VINES */,
    257 /* TWISTING_VINES */,
    258 /* CRIMSON_PLANKS */,
    260 /* CRIMSON_SLAB */,
    262 /* CRIMSON_STAIRS */,
    264 /* CRIMSON_FENCE */,
    266 /* CRIMSON_FENCE_GATE */,
    259 /* WARPED_PLANKS */,
    261 /* WARPED_SLAB */,
    263 /* WARPED_STAIRS */,
    265 /* WARPED_FENCE */,
    267 /* WARPED_FENCE_GATE */,
    272 /* CRIMSON_TRAPDOOR */,
    273 /* WARPED_TRAPDOOR */
  ];
  for (const id of NETHER_BLOCKS) {
    const d2 = DEFS.get(id);
    OPAQUE_LUT[id] = d2.opaque ? 1 : 0;
    OCCLUDE_LUT[id] = d2.occludes ? 1 : 0;
  }
  CROSS_BLOCKS.add(250 /* CRIMSON_ROOTS */).add(251 /* WARPED_ROOTS */).add(256 /* WEEPING_VINES */).add(257 /* TWISTING_VINES */);
  FLOOR_BLOCKS.add(250 /* CRIMSON_ROOTS */).add(251 /* WARPED_ROOTS */).add(256 /* WEEPING_VINES */).add(257 /* TWISTING_VINES */);
  SELF_STACKING.add(257 /* TWISTING_VINES */);
  var HANGING_PLANTS = /* @__PURE__ */ new Set([256 /* WEEPING_VINES */]);
  var VINE_BLOCKS = /* @__PURE__ */ new Set([256 /* WEEPING_VINES */, 257 /* TWISTING_VINES */]);
  var CLIMBABLE = /* @__PURE__ */ new Set([48 /* LADDER */, 256 /* WEEPING_VINES */, 257 /* TWISTING_VINES */]);
  function idByName(name) {
    for (const d2 of DEFS.values()) if (d2.name === name) return d2.id;
    return 0;
  }
  var nuggetId = -1;
  Object.defineProperty(DEFS.get(248 /* NETHER_GOLD_ORE */), "drop", {
    configurable: true,
    enumerable: true,
    get: () => {
      if (nuggetId <= 0) nuggetId = idByName("gold_nugget");
      return nuggetId ? { id: nuggetId, min: 2, max: 6 } : void 0;
    }
  });
  for (const list of [PLACEABLE, CREATIVE_ITEMS]) {
    list.splice(list.indexOf(79 /* NETHER_BRICKS */) + 1, 0, ...NETHER_BLOCKS);
  }
  CREATIVE_ITEMS.splice(CREATIVE_ITEMS.indexOf(141 /* WOOD_DOOR */) + 1, 0, 390 /* CRIMSON_DOOR */, 391 /* WARPED_DOOR */, 392 /* IRON_DOOR */);
  for (const list of [PLACEABLE, CREATIVE_ITEMS]) list.splice(list.indexOf(273 /* WARPED_TRAPDOOR */) + 1, 0, 276 /* IRON_TRAPDOOR */);
  blockDef({
    id: 252 /* NETHERITE_BLOCK */,
    name: "netherite_block",
    label: "Block of Netherite",
    hardness: 12,
    tool: "pickaxe",
    minTier: 8,
    sound: "stone",
    faces: { top: "netherite_block", bottom: "netherite_block", sides: "netherite_block" }
  });
  blockDef({
    id: 253 /* SOUL_TORCH */,
    name: "soul_torch",
    label: "Soul Torch",
    hardness: 0,
    sound: "wood",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "soul_torch", bottom: "soul_torch", sides: "soul_torch" }
  });
  blockDef({
    id: 254 /* SOUL_LANTERN */,
    name: "soul_lantern",
    label: "Soul Lantern",
    hardness: 1.5,
    tool: "pickaxe",
    sound: "stone",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "soul_lantern", bottom: "soul_lantern", sides: "soul_lantern" }
  });
  blockDef({
    id: 255 /* RESPAWN_ANCHOR */,
    name: "respawn_anchor",
    label: "Respawn Anchor",
    hardness: 9,
    tool: "pickaxe",
    minTier: 8,
    sound: "stone",
    faces: { top: "respawn_anchor_top", bottom: "respawn_anchor_bottom", sides: "respawn_anchor_side_0" }
  });
  itemDef({ id: 365 /* NETHERITE_SCRAP */, name: "netherite_scrap", label: "Netherite Scrap", sprite: "netherite_scrap" });
  itemDef({ id: 366 /* NETHERITE_INGOT */, name: "netherite_ingot", label: "Netherite Ingot", sprite: "netherite_ingot" });
  for (const [id, kind, damage] of [
    [367 /* NETHERITE_PICK */, "pickaxe", 6],
    [368 /* NETHERITE_AXE */, "axe", 10],
    [369 /* NETHERITE_SHOVEL */, "shovel", 6],
    [370 /* NETHERITE_SWORD */, "sword", 8]
  ]) {
    itemDef({
      id,
      name: `netherite_${kind}`,
      label: `Netherite ${kind[0].toUpperCase()}${kind.slice(1)}`,
      sprite: `netherite_${kind}`,
      stack: 1,
      toolInfo: { kind, tier: 9, damage, speed: 9 },
      durability: 2031
    });
  }
  armorDef(371 /* NETHERITE_HELMET */, "netherite_helmet", "Netherite Helmet", "netherite_helmet", ARMOR_HEAD, 3, 407);
  armorDef(372 /* NETHERITE_CHEST */, "netherite_chestplate", "Netherite Chestplate", "netherite_chest", ARMOR_CHEST, 8, 592);
  armorDef(373 /* NETHERITE_LEGS */, "netherite_leggings", "Netherite Leggings", "netherite_legs", ARMOR_LEGS, 6, 555);
  armorDef(374 /* NETHERITE_BOOTS */, "netherite_boots", "Netherite Boots", "netherite_boots", ARMOR_FEET, 3, 481);
  itemDef({ id: 375 /* FIRE_CHARGE */, name: "fire_charge", label: "Fire Charge", sprite: "fire_charge" });
  itemDef({ id: 377 /* PORTAL_COMPASS */, name: "portal_compass", label: "Portal Compass", sprite: "portal_compass", stack: 1 });
  var SOUL_LIGHTS = /* @__PURE__ */ new Set([253 /* SOUL_TORCH */, 254 /* SOUL_LANTERN */]);
  SHAPED.add(254 /* SOUL_LANTERN */);
  SHAPED.add(255 /* RESPAWN_ANCHOR */);
  META_BLOCKS.add(254 /* SOUL_LANTERN */);
  META_BLOCKS.add(255 /* RESPAWN_ANCHOR */);
  FLOOR_BLOCKS.add(253 /* SOUL_TORCH */);
  for (const id of [252 /* NETHERITE_BLOCK */, 255 /* RESPAWN_ANCHOR */]) {
    OPAQUE_LUT[id] = 1;
    OCCLUDE_LUT[id] = 1;
  }
  PLACEABLE.push(252 /* NETHERITE_BLOCK */, 253 /* SOUL_TORCH */, 254 /* SOUL_LANTERN */, 255 /* RESPAWN_ANCHOR */);
  CREATIVE_ITEMS.push(
    252 /* NETHERITE_BLOCK */,
    253 /* SOUL_TORCH */,
    254 /* SOUL_LANTERN */,
    255 /* RESPAWN_ANCHOR */,
    365 /* NETHERITE_SCRAP */,
    366 /* NETHERITE_INGOT */,
    367 /* NETHERITE_PICK */,
    368 /* NETHERITE_AXE */,
    369 /* NETHERITE_SHOVEL */,
    370 /* NETHERITE_SWORD */,
    371 /* NETHERITE_HELMET */,
    372 /* NETHERITE_CHEST */,
    373 /* NETHERITE_LEGS */,
    374 /* NETHERITE_BOOTS */,
    375 /* FIRE_CHARGE */,
    377 /* PORTAL_COMPASS */
  );
  blockDef({
    id: 280 /* REDSTONE_TORCH */,
    name: "redstone_torch",
    label: "Redstone Torch",
    hardness: 0,
    sound: "wood",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "redstone_torch", bottom: "redstone_torch", sides: "redstone_torch" }
  });
  blockDef({
    id: 281 /* REDSTONE_TORCH_OFF */,
    name: "redstone_torch_off",
    label: "Redstone Torch",
    hardness: 0,
    sound: "wood",
    solid: false,
    opaque: false,
    occludes: false,
    drop: { id: 280 /* REDSTONE_TORCH */, min: 1, max: 1 },
    faces: { top: "redstone_torch_off", bottom: "redstone_torch_off", sides: "redstone_torch_off" }
  });
  blockDef({
    id: 282 /* REDSTONE_BLOCK */,
    name: "redstone_block",
    label: "Block of Redstone",
    hardness: 5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "redstone_block", bottom: "redstone_block", sides: "redstone_block" }
  });
  blockDef({
    id: 283 /* REPEATER */,
    name: "repeater",
    label: "Redstone Repeater",
    hardness: 0,
    sound: "stone",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "repeater", bottom: "smooth_stone", sides: "smooth_stone_slab_side" }
  });
  blockDef({
    id: 284 /* STONE_PRESSURE_PLATE */,
    name: "stone_pressure_plate",
    label: "Stone Pressure Plate",
    hardness: 0.5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "stone", bottom: "stone", sides: "stone" }
  });
  blockDef({
    id: 285 /* NOTE_BLOCK */,
    name: "note_block",
    label: "Note Block",
    hardness: 0.8,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    faces: { top: "note_block", bottom: "note_block", sides: "note_block" }
  });
  for (const id of [282 /* REDSTONE_BLOCK */, 285 /* NOTE_BLOCK */]) {
    OPAQUE_LUT[id] = 1;
    OCCLUDE_LUT[id] = 1;
  }
  FLOOR_BLOCKS.add(280 /* REDSTONE_TORCH */).add(281 /* REDSTONE_TORCH_OFF */).add(283 /* REPEATER */).add(284 /* STONE_PRESSURE_PLATE */);
  for (const list of [PLACEABLE, CREATIVE_ITEMS]) {
    list.splice(list.indexOf(76 /* PRESSURE_PLATE */) + 1, 0, 284 /* STONE_PRESSURE_PLATE */);
    list.splice(list.indexOf(73 /* STONE_BUTTON */) + 1, 0, 280 /* REDSTONE_TORCH */, 283 /* REPEATER */, 282 /* REDSTONE_BLOCK */, 285 /* NOTE_BLOCK */);
  }
  var REDSTONE_IDS = /* @__PURE__ */ new Set([
    68 /* REDSTONE_WIRE */,
    71 /* LEVER */,
    72 /* WOODEN_BUTTON */,
    73 /* STONE_BUTTON */,
    76 /* PRESSURE_PLATE */,
    284 /* STONE_PRESSURE_PLATE */,
    69 /* REDSTONE_LAMP */,
    70 /* REDSTONE_LAMP_LIT */,
    74 /* PISTON */,
    75 /* STICKY_PISTON */,
    77 /* PISTON_HEAD */,
    280 /* REDSTONE_TORCH */,
    281 /* REDSTONE_TORCH_OFF */,
    282 /* REDSTONE_BLOCK */,
    283 /* REPEATER */,
    285 /* NOTE_BLOCK */,
    286 /* COMPARATOR */,
    287 /* OBSERVER */,
    288 /* DAYLIGHT_DETECTOR */,
    290 /* POWERED_RAIL */,
    291 /* DETECTOR_RAIL */,
    292 /* ACTIVATOR_RAIL */,
    ...DOOR_IDS,
    ...TRAPDOOR_IDS
  ]);
  blockDef({
    id: 286 /* COMPARATOR */,
    name: "comparator",
    label: "Redstone Comparator",
    hardness: 0,
    sound: "stone",
    solid: false,
    opaque: false,
    occludes: false,
    faces: { top: "comparator", bottom: "smooth_stone", sides: "smooth_stone_slab_side" }
  });
  blockDef({
    id: 287 /* OBSERVER */,
    name: "observer",
    label: "Observer",
    hardness: 3,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "observer_top", bottom: "observer_top", sides: "observer_front", front: "observer_front" }
  });
  blockDef({
    id: 288 /* DAYLIGHT_DETECTOR */,
    name: "daylight_detector",
    label: "Daylight Detector",
    hardness: 0.2,
    tool: "axe",
    sound: "wood",
    fuel: 15,
    solid: true,
    opaque: false,
    occludes: false,
    faces: { top: "daylight_detector_top", bottom: "planks", sides: "daylight_detector_side" }
  });
  OPAQUE_LUT[287 /* OBSERVER */] = 1;
  OCCLUDE_LUT[287 /* OBSERVER */] = 1;
  SHAPED.add(288 /* DAYLIGHT_DETECTOR */);
  META_BLOCKS.add(288 /* DAYLIGHT_DETECTOR */);
  FLOOR_BLOCKS.add(286 /* COMPARATOR */);
  for (const list of [PLACEABLE, CREATIVE_ITEMS]) {
    list.splice(list.indexOf(283 /* REPEATER */) + 1, 0, 286 /* COMPARATOR */, 287 /* OBSERVER */, 288 /* DAYLIGHT_DETECTOR */);
  }
  for (const [id, name, label, tile] of [
    [289 /* RAIL */, "rail", "Rail", "rail"],
    [290 /* POWERED_RAIL */, "powered_rail", "Powered Rail", "powered_rail"],
    [291 /* DETECTOR_RAIL */, "detector_rail", "Detector Rail", "detector_rail"],
    [292 /* ACTIVATOR_RAIL */, "activator_rail", "Activator Rail", "activator_rail"]
  ]) {
    blockDef({
      id,
      name,
      label,
      hardness: 0.7,
      tool: "pickaxe",
      sound: "stone",
      solid: false,
      opaque: false,
      occludes: false,
      faces: { top: tile, bottom: tile, sides: tile }
    });
  }
  itemDef({ id: 395 /* MINECART */, name: "minecart", label: "Minecart", sprite: "minecart", stack: 1 });
  var RAIL_IDS = /* @__PURE__ */ new Set([289 /* RAIL */, 290 /* POWERED_RAIL */, 291 /* DETECTOR_RAIL */, 292 /* ACTIVATOR_RAIL */]);
  for (const id of RAIL_IDS) {
    META_BLOCKS.add(id);
    FLOOR_BLOCKS.add(id);
  }
  for (const list of [PLACEABLE, CREATIVE_ITEMS]) {
    list.splice(list.indexOf(288 /* DAYLIGHT_DETECTOR */) + 1, 0, 289 /* RAIL */, 290 /* POWERED_RAIL */, 291 /* DETECTOR_RAIL */, 292 /* ACTIVATOR_RAIL */);
  }
  CREATIVE_ITEMS.splice(CREATIVE_ITEMS.indexOf(292 /* ACTIVATOR_RAIL */) + 1, 0, 395 /* MINECART */);
  for (const d2 of MOB_ITEMS) {
    itemDef(d2);
    CREATIVE_ITEMS.splice(CREATIVE_ITEMS.indexOf(395 /* MINECART */) + 1, 0, d2.id);
  }
  var RAIL_Y = 1 / 16;
  var AQUATIC = /* @__PURE__ */ new Set([
    451 /* KELP */,
    452 /* SEAGRASS */,
    458 /* PINK_CORAL_FAN */,
    459 /* ORANGE_CORAL_FAN */,
    460 /* YELLOW_CORAL_FAN */,
    461 /* PURPLE_CORAL_FAN */,
    462 /* BLUE_CORAL_FAN */,
    463 /* SEA_PICKLE */
  ]);
  var WET_LUT = new Uint8Array(ID_LIMIT);
  WET_LUT[10 /* WATER */] = 1;
  for (const id of AQUATIC) WET_LUT[id] = 1;
  var GROUND_COVER = /* @__PURE__ */ new Set([436 /* PINK_PETALS */, 437 /* LEAF_LITTER */, 439 /* MOSS_CARPET */]);
  var CLINGING = /* @__PURE__ */ new Set([472 /* GLOW_LICHEN */, 474 /* VINES */]);
  var FLOATING = /* @__PURE__ */ new Set([448 /* LOTUS_PAD */, 449 /* LOTUS_FLOWER */]);
  var PLANT_MODELS = /* @__PURE__ */ new Set([...GROUND_COVER, ...CLINGING, ...FLOATING, 427 /* BAMBOO */, 441 /* LARGE_GRASS */]);
  var SKY_THIN = /* @__PURE__ */ new Set([...PLANT_MODELS, 489 /* PAPER_LANTERN */, 490 /* BLUE_PAPER_LANTERN */]);
  var cutout = { solid: false, opaque: false, occludes: false };
  var plantDef = (id, name, label, extra = {}, tile = name) => blockDef({
    id,
    name,
    label,
    hardness: 0,
    sound: "grass",
    ...cutout,
    faces: { top: tile, bottom: tile, sides: tile },
    ...extra
  });
  var NEW_WOODS = [
    [
      "cherry",
      "Cherry",
      400 /* CHERRY_LOG */,
      401 /* CHERRY_PLANKS */,
      403 /* CHERRY_SAPLING */,
      404 /* CHERRY_SLAB */,
      405 /* CHERRY_STAIRS */,
      406 /* CHERRY_FENCE */,
      407 /* CHERRY_FENCE_GATE */,
      408 /* CHERRY_DOOR_LOWER */,
      409 /* CHERRY_DOOR_UPPER */,
      410 /* CHERRY_TRAPDOOR */,
      510 /* CHERRY_DOOR */
    ],
    [
      "maple",
      "Maple",
      411 /* MAPLE_LOG */,
      412 /* MAPLE_PLANKS */,
      414 /* MAPLE_SAPLING */,
      415 /* MAPLE_SLAB */,
      416 /* MAPLE_STAIRS */,
      417 /* MAPLE_FENCE */,
      418 /* MAPLE_FENCE_GATE */,
      419 /* MAPLE_DOOR_LOWER */,
      420 /* MAPLE_DOOR_UPPER */,
      421 /* MAPLE_TRAPDOOR */,
      511 /* MAPLE_DOOR */
    ],
    [
      "bamboo",
      "Bamboo",
      424 /* BAMBOO_BLOCK */,
      425 /* BAMBOO_PLANKS */,
      428 /* BAMBOO_SHOOT */,
      429 /* BAMBOO_SLAB */,
      430 /* BAMBOO_STAIRS */,
      431 /* BAMBOO_FENCE */,
      432 /* BAMBOO_FENCE_GATE */,
      433 /* BAMBOO_DOOR_LOWER */,
      434 /* BAMBOO_DOOR_UPPER */,
      435 /* BAMBOO_TRAPDOOR */,
      512 /* BAMBOO_DOOR */
    ]
  ];
  function slabSet(slab, stairs, full, tile, label, tool) {
    const wood = tool === "axe";
    const common = {
      hardness: 2,
      tool,
      minTier: wood ? void 0 : 2,
      sound: wood ? "wood" : "stone",
      opaque: false,
      occludes: false,
      faces: { top: tile, bottom: tile, sides: tile },
      ...wood ? { fuel: 7 } : {}
    };
    const stem = label.toLowerCase().replace(/ /g, "_");
    blockDef({ id: slab, name: `${stem}_slab`, label: `${label} Slab`, ...common });
    blockDef({ id: stairs, name: `${stem}_stairs`, label: `${label} Stairs`, ...common });
    SLAB_KINDS.push([slab, stairs, full, tile, tile, label, tool]);
    SLAB_IDS.add(slab);
    STAIR_IDS.add(stairs);
    for (const id of [slab, stairs]) {
      SHAPED.add(id);
      META_BLOCKS.add(id);
    }
  }
  for (const [stem, label, log, planks, sapling, slab, stairs, fence, gate, lower, upper, trap, item2] of NEW_WOODS) {
    const p = `${stem}_planks`, wood = { tool: "axe", sound: "wood" };
    const logName = stem === "bamboo" ? "bamboo_block" : `${stem}_log`;
    blockDef({
      id: log,
      name: logName,
      label: stem === "bamboo" ? "Block of Bamboo" : `${label} Log`,
      hardness: 2,
      ...wood,
      fuel: 15,
      faces: { top: `${logName}_top`, bottom: `${logName}_top`, sides: `${logName}_side` }
    });
    blockDef({ id: planks, name: p, label: `${label} Planks`, hardness: 2, ...wood, fuel: 15, faces: { top: p, bottom: p, sides: p } });
    if (stem === "bamboo") plantDef(sapling, "bamboo_shoot", "Bamboo Shoot", { sound: "wood", food: 1, sat: 0.6 });
    else plantDef(sapling, `${stem}_sapling`, `${label} Sapling`);
    slabSet(slab, stairs, planks, p, label, "axe");
    blockDef({ id: fence, name: `${stem}_fence`, label: `${label} Fence`, hardness: 2, ...wood, fuel: 15, opaque: false, occludes: false, faces: { top: p, bottom: p, sides: p } });
    blockDef({ id: gate, name: `${stem}_fence_gate`, label: `${label} Fence Gate`, hardness: 2, ...wood, fuel: 15, opaque: false, occludes: false, faces: { top: p, bottom: p, sides: p } });
    FENCE_IDS.add(fence);
    GATE_IDS.add(gate);
    for (const id of [fence, gate]) {
      SHAPED.add(id);
      META_BLOCKS.add(id);
    }
    const dl = `${stem}_door_lower`, du = `${stem}_door_upper`, tr = `${stem}_trapdoor`;
    blockDef({ id: lower, name: `${stem}_door_bottom`, label: `${label} Door`, hardness: 1, ...wood, fuel: 10, ...cutout, drop: { id: item2, min: 1, max: 1 }, faces: { top: p, bottom: p, sides: dl, front: dl } });
    blockDef({ id: upper, name: `${stem}_door_top`, label: `${label} Door`, hardness: 1, ...wood, fuel: 10, ...cutout, drop: null, faces: { top: p, bottom: p, sides: du, front: du } });
    blockDef({ id: trap, name: tr, label: `${label} Trapdoor`, hardness: 1, ...wood, fuel: 10, ...cutout, faces: { top: tr, bottom: tr, sides: tr } });
    itemDef({ id: item2, name: `${stem}_door`, label: `${label} Door`, sprite: `${stem}_door` });
    DOOR_KINDS.push([lower, upper, item2]);
    DOOR_LOWERS.add(lower);
    DOOR_UPPERS.add(upper);
    DOOR_IDS.add(lower).add(upper);
    DOOR_ITEMS.add(item2);
    TRAPDOOR_IDS.add(trap);
    for (const id of [lower, upper, trap]) REDSTONE_IDS.add(id);
  }
  slabSet(493 /* ROOF_TILE_SLAB */, 494 /* ROOF_TILE_STAIRS */, 492 /* ROOF_TILES */, "roof_tiles", "Roof Tile", "pickaxe");
  for (const [id, name, label] of [
    [402 /* CHERRY_LEAVES */, "cherry_leaves", "Cherry Blossoms"],
    [413 /* MAPLE_LEAVES */, "maple_leaves", "Red Maple Leaves"],
    [422 /* ORANGE_MAPLE_LEAVES */, "orange_maple_leaves", "Orange Maple Leaves"],
    [423 /* GOLDEN_MAPLE_LEAVES */, "golden_maple_leaves", "Golden Maple Leaves"],
    [426 /* BAMBOO_LEAVES */, "bamboo_leaves", "Bamboo Leaves"]
  ]) {
    blockDef({ id, name, label, hardness: 0.2, sound: "grass", opaque: false, occludes: true, drop: null, faces: { top: name, bottom: name, sides: name } });
    LEAF_BLOCKS.add(id);
  }
  plantDef(436 /* PINK_PETALS */, "pink_petals", "Pink Petals");
  plantDef(437 /* LEAF_LITTER */, "leaf_litter", "Fallen Leaves", { fuel: 5 });
  plantDef(439 /* MOSS_CARPET */, "moss_carpet", "Moss Carpet", {}, "moss_block");
  plantDef(440 /* FERN */, "fern", "Fern", { drop: null });
  plantDef(441 /* LARGE_GRASS */, "large_grass", "Large Grass", { drop: null }, "large_grass_top");
  plantDef(443 /* LAVENDER */, "lavender", "Lavender");
  plantDef(444 /* RED_TULIP */, "red_tulip", "Red Tulip");
  plantDef(445 /* PINK_TULIP */, "pink_tulip", "Pink Tulip");
  plantDef(446 /* YELLOW_TULIP */, "yellow_tulip", "Yellow Tulip");
  plantDef(447 /* WHITE_TULIP */, "white_tulip", "White Tulip");
  plantDef(450 /* WILD_RICE */, "wild_rice", "Wild Rice", { drop: { id: 518 /* RICE */, min: 1, max: 3 } });
  plantDef(499 /* BERRY_BUSH */, "berry_bush", "Berry Bush", { hardness: 0.2, drop: { id: 513 /* SWEET_BERRIES */, min: 1, max: 3 } });
  plantDef(448 /* LOTUS_PAD */, "lotus_pad", "Lotus Pad", { solid: true });
  plantDef(449 /* LOTUS_FLOWER */, "lotus_flower", "Lotus Flower", { solid: true });
  def(449 /* LOTUS_FLOWER */).faces = { top: "lotus_bloom", bottom: "lotus_bloom", sides: "lotus_bloom" };
  plantDef(474 /* VINES */, "vines", "Vines", { hardness: 0.2, drop: null });
  plantDef(472 /* GLOW_LICHEN */, "glow_lichen", "Glow Lichen", { hardness: 0.2 });
  plantDef(473 /* GLOW_BERRY_VINES */, "glow_berry_vines", "Glow Berry Vines", { drop: { id: 514 /* GLOW_BERRIES */, min: 1, max: 2 } });
  plantDef(427 /* BAMBOO */, "bamboo", "Bamboo", { hardness: 0.6, tool: "axe", sound: "wood", solid: true, fuel: 2.5 }, "bamboo_stalk");
  plantDef(451 /* KELP */, "kelp", "Kelp");
  plantDef(452 /* SEAGRASS */, "seagrass", "Seagrass", { drop: null });
  plantDef(463 /* SEA_PICKLE */, "sea_pickle", "Sea Pickle");
  var CORALS = [
    [453 /* PINK_CORAL_BLOCK */, 458 /* PINK_CORAL_FAN */, "pink", "Pink"],
    [454 /* ORANGE_CORAL_BLOCK */, 459 /* ORANGE_CORAL_FAN */, "orange", "Orange"],
    [455 /* YELLOW_CORAL_BLOCK */, 460 /* YELLOW_CORAL_FAN */, "yellow", "Yellow"],
    [456 /* PURPLE_CORAL_BLOCK */, 461 /* PURPLE_CORAL_FAN */, "purple", "Purple"],
    [457 /* BLUE_CORAL_BLOCK */, 462 /* BLUE_CORAL_FAN */, "blue", "Blue"]
  ];
  for (const [block, fan, stem, label] of CORALS) {
    cube(block, `${stem}_coral_block`, `${label} Coral Block`, `${stem}_coral_block`);
    plantDef(fan, `${stem}_coral_fan`, `${label} Coral Fan`);
  }
  cube(477 /* CALCITE */, "calcite", "Calcite", "calcite", { hardness: 0.75 });
  cube(478 /* TUFF */, "tuff", "Tuff", "tuff");
  cube(479 /* ANDESITE */, "andesite", "Andesite", "andesite");
  cube(480 /* LIMESTONE */, "limestone", "Limestone", "limestone");
  cube(467 /* DRIPSTONE_BLOCK */, "dripstone_block", "Dripstone Block", "dripstone_block");
  cube(470 /* AMETHYST_BLOCK */, "amethyst_block", "Block of Amethyst", "amethyst_block", { sound: "glass" });
  cube(475 /* RED_SAND */, "red_sand", "Red Sand", "red_sand", { hardness: 0.5, tool: "shovel", minTier: void 0, sound: "sand" });
  blockDef({
    id: 476 /* RED_SANDSTONE */,
    name: "red_sandstone",
    label: "Red Sandstone",
    hardness: 0.8,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "red_sandstone_top", bottom: "red_sandstone_top", sides: "red_sandstone_side" }
  });
  cube(465 /* RED_TERRACOTTA */, "red_terracotta", "Red Terracotta", "red_terracotta", { hardness: 1.25 });
  cube(442 /* YELLOW_TERRACOTTA */, "yellow_terracotta", "Yellow Terracotta", "yellow_terracotta", { hardness: 1.25 });
  cube(481 /* MUD */, "mud", "Mud", "mud", { hardness: 0.5, tool: "shovel", minTier: void 0, sound: "sand" });
  cube(438 /* MOSS_BLOCK */, "moss_block", "Moss Block", "moss_block", { hardness: 0.1, tool: "hoe", minTier: void 0, sound: "grass" });
  blockDef({
    id: 495 /* MYCELIUM */,
    name: "mycelium",
    label: "Mycelium",
    hardness: 0.6,
    tool: "shovel",
    sound: "grass",
    faces: { top: "mycelium_top", bottom: "dirt", sides: "mycelium_side" }
  });
  blockDef({
    id: 488 /* STEAM_VENT */,
    name: "steam_vent",
    label: "Steam Vent",
    hardness: 1.5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    faces: { top: "steam_vent_top", bottom: "calcite", sides: "steam_vent_side" }
  });
  cube(482 /* COPPER_ORE */, "copper_ore", "Copper Ore", "copper_ore", { hardness: 3, minTier: 4 });
  cube(484 /* LAPIS_ORE */, "lapis_ore", "Lapis Lazuli Ore", "lapis_ore", { hardness: 3, minTier: 4, drop: { id: 509 /* LAPIS */, min: 3, max: 6 } });
  cube(486 /* EMERALD_ORE */, "emerald_ore", "Emerald Ore", "emerald_ore", { hardness: 3, minTier: 6, drop: { id: 143 /* EMERALD */, min: 1, max: 1 } });
  cube(483 /* COPPER_BLOCK */, "copper_block", "Block of Copper", "copper_block", { hardness: 3, minTier: 4 });
  cube(485 /* LAPIS_BLOCK */, "lapis_block", "Block of Lapis Lazuli", "lapis_block", { hardness: 3, minTier: 4 });
  plantDef(468 /* STALACTITE */, "stalactite", "Stalactite", { hardness: 0.6, tool: "pickaxe", sound: "stone" }, "stalactite_tip");
  plantDef(469 /* STALAGMITE */, "stalagmite", "Stalagmite", { hardness: 0.6, tool: "pickaxe", sound: "stone" }, "stalagmite_tip");
  plantDef(471 /* AMETHYST_CLUSTER */, "amethyst_cluster", "Amethyst Cluster", { hardness: 0.8, tool: "pickaxe", sound: "glass", drop: { id: 181 /* AMETHYST */, min: 2, max: 4 } });
  for (const [id, name, label, tile] of [
    [496 /* MUSHROOM_STEM */, "mushroom_stem", "Mushroom Stem", "mushroom_stem"],
    [497 /* RED_MUSHROOM_BLOCK */, "red_mushroom_block", "Red Mushroom Block", "red_mushroom_block"],
    [498 /* BROWN_MUSHROOM_BLOCK */, "brown_mushroom_block", "Brown Mushroom Block", "brown_mushroom_block"]
  ]) cube(id, name, label, tile, { hardness: 0.2, tool: "axe", minTier: void 0, sound: "wood" });
  cube(464 /* SEA_LANTERN */, "sea_lantern", "Sea Lantern", "sea_lantern", { hardness: 0.3, minTier: void 0, sound: "glass" });
  cube(466 /* PRISMARINE_BRICKS */, "prismarine_bricks", "Prismarine Bricks", "prismarine_bricks");
  cube(487 /* CELADON_TILES */, "celadon_tiles", "Celadon Tiles", "celadon_tiles", { hardness: 1.25 });
  cube(492 /* ROOF_TILES */, "roof_tiles", "Roof Tiles", "roof_tiles", { hardness: 1.5 });
  for (const [id, name, label] of [
    [489 /* PAPER_LANTERN */, "paper_lantern", "Paper Lantern"],
    [490 /* BLUE_PAPER_LANTERN */, "blue_paper_lantern", "Blue Paper Lantern"]
  ]) {
    blockDef({ id, name, label, hardness: 0.3, sound: "wood", opaque: false, occludes: false, faces: { top: "paper_lantern_cap", bottom: "paper_lantern_cap", sides: name } });
    SHAPED.add(id);
    META_BLOCKS.add(id);
  }
  blockDef({
    id: 491 /* STONE_LANTERN */,
    name: "stone_lantern",
    label: "Stone Lantern",
    hardness: 1.5,
    tool: "pickaxe",
    minTier: 2,
    sound: "stone",
    opaque: false,
    occludes: false,
    faces: { top: "andesite", bottom: "andesite", sides: "andesite" }
  });
  SHAPED.add(491 /* STONE_LANTERN */);
  META_BLOCKS.add(491 /* STONE_LANTERN */);
  for (const id of PLANT_MODELS) SHAPED.add(id);
  SOUL_LIGHTS.add(490 /* BLUE_PAPER_LANTERN */);
  SOUL_LIGHTS.add(471 /* AMETHYST_CLUSTER */);
  SOUL_LIGHTS.add(472 /* GLOW_LICHEN */);
  itemDef({ id: 500 /* COPPER_INGOT */, name: "copper_ingot", label: "Copper Ingot", sprite: "copper_ingot" });
  itemDef({ id: 509 /* LAPIS */, name: "lapis_lazuli", label: "Lapis Lazuli", sprite: "lapis" });
  for (const [id, kind, damage] of [
    [501 /* COPPER_PICK */, "pickaxe", 3],
    [502 /* COPPER_AXE */, "axe", 6],
    [503 /* COPPER_SHOVEL */, "shovel", 3],
    [504 /* COPPER_SWORD */, "sword", 5]
  ]) {
    itemDef({
      id,
      name: `copper_${kind}`,
      label: `Copper ${kind[0].toUpperCase()}${kind.slice(1)}`,
      sprite: `copper_${kind}`,
      stack: 1,
      toolInfo: { kind, tier: 4, damage, speed: 5 },
      durability: 190
    });
  }
  armorDef(505 /* COPPER_HELMET */, "copper_helmet", "Copper Helmet", "copper_helmet", ARMOR_HEAD, 2, 121);
  armorDef(506 /* COPPER_CHEST */, "copper_chestplate", "Copper Chestplate", "copper_chest", ARMOR_CHEST, 4, 176);
  armorDef(507 /* COPPER_LEGS */, "copper_leggings", "Copper Leggings", "copper_legs", ARMOR_LEGS, 3, 165);
  armorDef(508 /* COPPER_BOOTS */, "copper_boots", "Copper Boots", "copper_boots", ARMOR_FEET, 1, 143);
  armorDef(554 /* TURTLE_HELMET */, "turtle_helmet", "Turtle Shell", "turtle_helmet", ARMOR_HEAD, 2, 275);
  var foodDef = (id, name, label, food, sat, extra = {}) => itemDef({ id, name, label, sprite: name, food, sat, ...extra });
  foodDef(513 /* SWEET_BERRIES */, "sweet_berries", "Sweet Berries", 2, 1.2);
  foodDef(514 /* GLOW_BERRIES */, "glow_berries", "Glow Berries", 2, 1.2, { alwaysEdible: true });
  foodDef(515 /* CHERRIES */, "cherries", "Cherries", 3, 1.8);
  itemDef({ id: 516 /* CHESTNUT */, name: "chestnut", label: "Chestnut", sprite: "chestnut" });
  foodDef(517 /* ROASTED_CHESTNUT */, "roasted_chestnut", "Roasted Chestnuts", 5, 6);
  itemDef({ id: 518 /* RICE */, name: "rice", label: "Rice", sprite: "rice" });
  foodDef(519 /* LOTUS_ROOT */, "lotus_root", "Lotus Root", 2, 1.2);
  foodDef(520 /* DRIED_KELP */, "dried_kelp", "Dried Kelp", 1, 0.6);
  itemDef({ id: 521 /* MAPLE_SYRUP */, name: "maple_syrup", label: "Maple Syrup", sprite: "maple_syrup", stack: 16, food: 4, sat: 1.2 });
  foodDef(522 /* RICE_BALL */, "rice_ball", "Rice Ball", 5, 5);
  foodDef(523 /* SUSHI_ROLL */, "sushi_roll", "Sushi Roll", 6, 7.2);
  foodDef(524 /* BAMBOO_RICE */, "bamboo_rice", "Bamboo Rice", 8, 9.6, { stack: 16 });
  foodDef(525 /* HOT_POT */, "hot_pot", "Hot Pot", 12, 16, { stack: 1 });
  foodDef(526 /* LOTUS_SOUP */, "lotus_soup", "Lotus Root Soup", 8, 10, { stack: 1 });
  foodDef(527 /* BERRY_PIE */, "berry_pie", "Berry Pie", 8, 6);
  foodDef(528 /* MOONCAKE */, "mooncake", "Mooncake", 7, 9);
  foodDef(529 /* PANCAKES */, "pancakes", "Maple Pancakes", 9, 9, { stack: 16 });
  foodDef(530 /* SAKURA_MOCHI */, "sakura_mochi", "Sakura Mochi", 5, 5);
  itemDef({ id: 531 /* FLOWER_TEA */, name: "flower_tea", label: "Flower Tea", sprite: "flower_tea", stack: 16, food: 2, sat: 2, alwaysEdible: true });
  itemDef({ id: 532 /* FIRECRACKER */, name: "firecracker", label: "Firecrackers", sprite: "firecracker", stack: 16 });
  itemDef({ id: 533 /* PAPER_FAN */, name: "paper_fan", label: "Paper Fan", sprite: "paper_fan", stack: 1, durability: 96 });
  foodDef(540 /* RAW_SALMON */, "raw_salmon", "Raw Salmon", 2, 0.4);
  foodDef(541 /* COOKED_SALMON */, "cooked_salmon", "Cooked Salmon", 6, 9.6);
  foodDef(542 /* VENISON */, "venison", "Raw Venison", 3, 1.8);
  foodDef(543 /* COOKED_VENISON */, "cooked_venison", "Cooked Venison", 8, 12.8);
  foodDef(552 /* RAW_DUCK */, "raw_duck", "Raw Duck", 2, 1.2);
  foodDef(553 /* COOKED_DUCK */, "cooked_duck", "Roast Duck", 7, 9);
  foodDef(550 /* TROPICAL_FISH */, "tropical_fish", "Tropical Fish", 1, 0.2);
  itemDef({ id: 544 /* INK_SAC */, name: "ink_sac", label: "Ink Sac", sprite: "ink_sac" });
  itemDef({ id: 545 /* GLOW_INK_SAC */, name: "glow_ink_sac", label: "Glow Ink Sac", sprite: "glow_ink_sac" });
  itemDef({ id: 546 /* HONEY_BOTTLE */, name: "honey_bottle", label: "Honey Bottle", sprite: "honey_bottle", stack: 16, food: 6, sat: 1.2 });
  itemDef({ id: 547 /* HONEYCOMB */, name: "honeycomb", label: "Honeycomb", sprite: "honeycomb" });
  itemDef({ id: 548 /* SLIME_BALL */, name: "slime_ball", label: "Slimeball", sprite: "slime_ball" });
  itemDef({ id: 549 /* TURTLE_SCUTE */, name: "turtle_scute", label: "Turtle Scute", sprite: "turtle_scute" });
  itemDef({ id: 551 /* GOAT_HORN */, name: "goat_horn", label: "Goat Horn", sprite: "goat_horn", stack: 1 });
  var WIDE_CROSS = [
    403 /* CHERRY_SAPLING */,
    414 /* MAPLE_SAPLING */,
    428 /* BAMBOO_SHOOT */,
    440 /* FERN */,
    443 /* LAVENDER */,
    444 /* RED_TULIP */,
    445 /* PINK_TULIP */,
    446 /* YELLOW_TULIP */,
    447 /* WHITE_TULIP */,
    450 /* WILD_RICE */,
    499 /* BERRY_BUSH */,
    473 /* GLOW_BERRY_VINES */,
    468 /* STALACTITE */,
    469 /* STALAGMITE */,
    471 /* AMETHYST_CLUSTER */
  ];
  for (const id of [...WIDE_CROSS, ...AQUATIC]) CROSS_BLOCKS.add(id);
  for (const id of [...WIDE_CROSS, ...AQUATIC, ...GROUND_COVER, 441 /* LARGE_GRASS */, 427 /* BAMBOO */, ...FLOATING, ...CLINGING]) FLOOR_BLOCKS.add(id);
  SELF_STACKING.add(427 /* BAMBOO */).add(451 /* KELP */).add(469 /* STALAGMITE */);
  HANGING_PLANTS.add(473 /* GLOW_BERRY_VINES */).add(468 /* STALACTITE */);
  VINE_BLOCKS.add(474 /* VINES */);
  CLIMBABLE.add(474 /* VINES */).add(473 /* GLOW_BERRY_VINES */);
  GRAVITY_BLOCKS.add(475 /* RED_SAND */);
  for (const t2 of ["fern", "large_grass", "large_grass_top", "vines"]) TINTED_TILES.add(t2);
  var wideFlam = (burn, catchK, ...ids) => {
    for (const id of ids) FLAMMABLE.set(id, { burn, catch: catchK });
  };
  wideFlam(5, 5, 400 /* CHERRY_LOG */, 411 /* MAPLE_LOG */, 424 /* BAMBOO_BLOCK */);
  for (const w of NEW_WOODS) wideFlam(20, 5, w[3], w[5], w[6], w[7], w[8], w[11]);
  wideFlam(60, 30, 402 /* CHERRY_LEAVES */, 413 /* MAPLE_LEAVES */, 422 /* ORANGE_MAPLE_LEAVES */, 423 /* GOLDEN_MAPLE_LEAVES */, 426 /* BAMBOO_LEAVES */, 427 /* BAMBOO */, 474 /* VINES */, 489 /* PAPER_LANTERN */, 490 /* BLUE_PAPER_LANTERN */);
  wideFlam(100, 60, 436 /* PINK_PETALS */, 437 /* LEAF_LITTER */, 440 /* FERN */, 441 /* LARGE_GRASS */, 443 /* LAVENDER */, 444 /* RED_TULIP */, 445 /* PINK_TULIP */, 446 /* YELLOW_TULIP */, 447 /* WHITE_TULIP */, 499 /* BERRY_BUSH */, 450 /* WILD_RICE */);
  var range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  var WIDE_BLOCKS = range(400 /* CHERRY_LOG */, 499 /* BERRY_BUSH */);
  for (const id of WIDE_BLOCKS) {
    const d2 = DEFS.get(id);
    OPAQUE_LUT[id] = d2.opaque ? 1 : 0;
    OCCLUDE_LUT[id] = d2.occludes ? 1 : 0;
  }
  var doorHalves = new Set(NEW_WOODS.flatMap((w) => [w[9], w[10]]));
  {
    const after = (anchor, ...ids) => {
      for (const list of [PLACEABLE, CREATIVE_ITEMS]) list.splice(list.indexOf(anchor) + 1, 0, ...ids);
    };
    after(80 /* JUNGLE_LOG */, 400 /* CHERRY_LOG */, 411 /* MAPLE_LOG */, 424 /* BAMBOO_BLOCK */);
    after(7 /* PLANKS */, 401 /* CHERRY_PLANKS */, 412 /* MAPLE_PLANKS */, 425 /* BAMBOO_PLANKS */);
    after(81 /* JUNGLE_LEAVES */, 402 /* CHERRY_LEAVES */, 413 /* MAPLE_LEAVES */, 422 /* ORANGE_MAPLE_LEAVES */, 423 /* GOLDEN_MAPLE_LEAVES */, 426 /* BAMBOO_LEAVES */);
    after(45 /* SAPLING */, 403 /* CHERRY_SAPLING */, 414 /* MAPLE_SAPLING */, 428 /* BAMBOO_SHOOT */, 427 /* BAMBOO */);
    after(
      37 /* TALL_GRASS */,
      440 /* FERN */,
      441 /* LARGE_GRASS */,
      443 /* LAVENDER */,
      444 /* RED_TULIP */,
      445 /* PINK_TULIP */,
      446 /* YELLOW_TULIP */,
      447 /* WHITE_TULIP */,
      450 /* WILD_RICE */,
      499 /* BERRY_BUSH */,
      436 /* PINK_PETALS */,
      437 /* LEAF_LITTER */,
      439 /* MOSS_CARPET */,
      474 /* VINES */,
      448 /* LOTUS_PAD */,
      449 /* LOTUS_FLOWER */,
      451 /* KELP */,
      452 /* SEAGRASS */,
      463 /* SEA_PICKLE */,
      ...CORALS.map((c) => c[1]),
      ...CORALS.map((c) => c[0])
    );
    after(3 /* STONE */, 479 /* ANDESITE */, 478 /* TUFF */, 477 /* CALCITE */, 480 /* LIMESTONE */, 467 /* DRIPSTONE_BLOCK */, 468 /* STALACTITE */, 469 /* STALAGMITE */);
    after(5 /* SAND */, 475 /* RED_SAND */, 481 /* MUD */, 438 /* MOSS_BLOCK */, 495 /* MYCELIUM */);
    after(21 /* SANDSTONE */, 476 /* RED_SANDSTONE */);
    after(92 /* TERRACOTTA */, 465 /* RED_TERRACOTTA */, 442 /* YELLOW_TERRACOTTA */, 487 /* CELADON_TILES */, 492 /* ROOF_TILES */, 493 /* ROOF_TILE_SLAB */, 494 /* ROOF_TILE_STAIRS */, 466 /* PRISMARINE_BRICKS */);
    after(83 /* AMETHYST_ORE */, 482 /* COPPER_ORE */, 484 /* LAPIS_ORE */, 486 /* EMERALD_ORE */);
    after(26 /* DIAMOND_BLOCK */, 483 /* COPPER_BLOCK */, 485 /* LAPIS_BLOCK */, 470 /* AMETHYST_BLOCK */, 471 /* AMETHYST_CLUSTER */);
    after(216 /* LANTERN */, 489 /* PAPER_LANTERN */, 490 /* BLUE_PAPER_LANTERN */, 491 /* STONE_LANTERN */, 464 /* SEA_LANTERN */, 472 /* GLOW_LICHEN */, 473 /* GLOW_BERRY_VINES */);
    after(215 /* RED_MUSHROOM */, 496 /* MUSHROOM_STEM */, 497 /* RED_MUSHROOM_BLOCK */, 498 /* BROWN_MUSHROOM_BLOCK */);
    after(222 /* OAK_SLAB */, ...NEW_WOODS.map((w) => w[5]));
    after(226 /* OAK_STAIRS */, ...NEW_WOODS.map((w) => w[6]));
    after(218 /* OAK_FENCE */, ...NEW_WOODS.map((w) => w[7]));
    after(219 /* FENCE_GATE */, ...NEW_WOODS.map((w) => w[8]));
    after(49 /* TRAPDOOR */, ...NEW_WOODS.map((w) => w[11]));
    after(78 /* MAGMA */, 488 /* STEAM_VENT */);
    const put2 = (anchor, ...ids) => {
      CREATIVE_ITEMS.splice(CREATIVE_ITEMS.indexOf(anchor) + 1, 0, ...ids);
    };
    put2(141 /* WOOD_DOOR */, 510 /* CHERRY_DOOR */, 511 /* MAPLE_DOOR */, 512 /* BAMBOO_DOOR */);
    put2(114 /* IRON_INGOT */, 500 /* COPPER_INGOT */);
    put2(143 /* EMERALD */, 509 /* LAPIS */);
    put2(109 /* STONE_SWORD */, 501 /* COPPER_PICK */, 502 /* COPPER_AXE */, 503 /* COPPER_SHOVEL */, 504 /* COPPER_SWORD */);
    put2(165 /* LEATHER_BOOTS */, 505 /* COPPER_HELMET */, 506 /* COPPER_CHEST */, 507 /* COPPER_LEGS */, 508 /* COPPER_BOOTS */, 554 /* TURTLE_HELMET */);
    put2(124 /* COOKED_BEEF */, 542 /* VENISON */, 543 /* COOKED_VENISON */, 552 /* RAW_DUCK */, 553 /* COOKED_DUCK */);
    put2(146 /* COOKED_FISH */, 540 /* RAW_SALMON */, 541 /* COOKED_SALMON */, 550 /* TROPICAL_FISH */);
    put2(
      126 /* APPLE */,
      515 /* CHERRIES */,
      513 /* SWEET_BERRIES */,
      514 /* GLOW_BERRIES */,
      516 /* CHESTNUT */,
      517 /* ROASTED_CHESTNUT */,
      518 /* RICE */,
      519 /* LOTUS_ROOT */,
      520 /* DRIED_KELP */,
      521 /* MAPLE_SYRUP */,
      546 /* HONEY_BOTTLE */,
      522 /* RICE_BALL */,
      523 /* SUSHI_ROLL */,
      524 /* BAMBOO_RICE */,
      525 /* HOT_POT */,
      526 /* LOTUS_SOUP */,
      527 /* BERRY_PIE */,
      528 /* MOONCAKE */,
      529 /* PANCAKES */,
      530 /* SAKURA_MOCHI */,
      531 /* FLOWER_TEA */
    );
    put2(302 /* SNOWBALL */, 548 /* SLIME_BALL */, 547 /* HONEYCOMB */, 544 /* INK_SAC */, 545 /* GLOW_INK_SAC */, 549 /* TURTLE_SCUTE */);
    put2(331 /* FIREWORK_ROCKET */, 532 /* FIRECRACKER */, 533 /* PAPER_FAN */, 551 /* GOAT_HORN */);
  }
  if (WIDE_BLOCKS.some((id) => !doorHalves.has(id) && !PLACEABLE.includes(id))) throw new Error("a new block is missing from the creative panel");

  // src/net/commands.ts
  var CATEGORIES = ["Travel", "Friends", "Your land", "Worlds", "Account", "Info", "This world", "Players", "Moderation"];
  var player = { name: "player", kind: "player" };
  var anyone = { name: "player", kind: "anyone" };
  var optPlayer = { ...player, opt: true };
  var coords = [{ name: "x", kind: "number" }, { name: "y", kind: "number" }, { name: "z", kind: "number" }];
  var reason = { name: "reason", kind: "text", opt: true };
  var mode = { name: "survival|creative", kind: ["survival", "creative"] };
  var item = { name: "item", kind: "item" };
  var count = { name: "count", kind: "number", opt: true };
  var TABLE = [
    // travel
    { name: "home", args: [], cat: "Travel", sp: true, help: "Go to your home (set it with /sethome)." },
    { name: "sethome", args: [], cat: "Travel", sp: true, help: "Make where you stand your home." },
    { name: "spawn", args: [], cat: "Travel", sp: true, help: "Go to the world spawn." },
    { name: "back", args: [], cat: "Travel", sp: true, help: "Go back to where you died or teleported from." },
    { name: "tpa", args: [player], cat: "Travel", help: "Ask to teleport to a player. They have a minute to answer." },
    { name: "tpaccept", aliases: ["tpyes"], args: [optPlayer], cat: "Travel", help: "Say yes to a teleport request." },
    { name: "tpdeny", aliases: ["tpno"], args: [optPlayer], cat: "Travel", help: "Say no to a teleport request." },
    { name: "warp", args: [{ name: "name", kind: "warp" }], cat: "Travel", help: "Go to a public place set up for everyone." },
    { name: "warps", args: [], cat: "Travel", help: "List the public places." },
    // friends
    { name: "msg", aliases: ["tell", "w"], args: [player, { name: "message", kind: "text" }], cat: "Friends", help: "Whisper to one player." },
    { name: "r", aliases: ["reply"], args: [{ name: "message", kind: "text" }], cat: "Friends", help: "Answer the last whisper." },
    { name: "who", aliases: ["list", "online"], args: [{ ...anyone, opt: true }], cat: "Friends", help: "Who is online, or more about one player." },
    // land
    { name: "claim", args: [{ name: "radius", kind: "number", opt: true }], cat: "Your land", help: "Protect the land around you: only you and people you trust can build, open chests or blow things up there." },
    { name: "unclaim", args: [], cat: "Your land", help: "Give up the claim you are standing in." },
    { name: "trust", args: [anyone], cat: "Your land", help: "Let a friend build on all your land." },
    { name: "untrust", args: [anyone], cat: "Your land", help: "Stop a player building on your land." },
    { name: "claims", args: [], cat: "Your land", help: "Your land, who you trust, and whose land this is." },
    // worlds
    { name: "worlds", aliases: ["leave"], args: [], cat: "Worlds", help: "Save, leave this world and go to the list of worlds." },
    { name: "link", aliases: ["invite"], args: [], cat: "Worlds", help: "Copy a link that brings friends straight to this world." },
    // account
    { name: "password", args: [], cat: "Account", help: "Change your password for this server (a private box opens)." },
    { name: "login", args: [], cat: "Account", help: "Become an admin of the whole server with its owner's password (a private box opens)." },
    { name: "logout", args: [], cat: "Account", admin: true, boss: true, help: "Stop being an admin of the server." },
    // info
    { name: "help", aliases: ["?", "commands"], args: [{ name: "command", kind: "command", opt: true }], cat: "Info", sp: true, help: "Show the commands you can use, or how to use one." },
    { name: "ping", args: [], cat: "Info", sp: { help: "How fast the server answers (there is none in single player)." }, help: "How fast the server answers you." },
    { name: "seed", args: [], cat: "Info", admin: true, sp: true, help: "Show the world seed." },
    // the world
    { name: "time", args: [{ name: "set", kind: ["set"] }, { name: "day|noon|sunset|night|midnight|0-1", kind: ["day", "noon", "sunset", "night", "midnight"] }], cat: "This world", admin: true, sp: true, help: "Set the time of day." },
    { name: "weather", args: [{ name: "clear|rain|thunder", kind: ["clear", "rain", "thunder"] }, { name: "seconds", kind: "number", opt: true }], cat: "This world", admin: true, sp: { args: [{ name: "clear|rain|thunder", kind: ["clear", "rain", "thunder"] }] }, help: "Change the weather." },
    { name: "setspawn", args: [], cat: "This world", admin: true, help: "Make where you stand the world spawn." },
    { name: "setwarp", args: [{ name: "name", kind: "warp" }], cat: "This world", admin: true, help: "Make where you stand a public place for /warp." },
    { name: "delwarp", args: [{ name: "name", kind: "warp" }], cat: "This world", admin: true, help: "Remove a public place." },
    // players
    { name: "tp", aliases: ["teleport"], args: [optPlayer, { ...player, name: "player | x y z" }], cat: "Players", admin: true, sp: { args: coords, help: "Teleport to coordinates (~ means from where you are)." }, help: "Teleport to a player or to coordinates, or move someone (~ means from where they are)." },
    { name: "tphere", args: [player], cat: "Players", admin: true, help: "Bring a player to you." },
    { name: "gamemode", aliases: ["gm"], args: [mode, optPlayer], cat: "Players", admin: true, sp: { args: [mode] }, help: "Switch a game mode." },
    { name: "give", args: [player, item, count], cat: "Players", admin: true, sp: { args: [item, count] }, help: "Give items by name." },
    { name: "heal", args: [optPlayer], cat: "Players", admin: true, sp: { args: [] }, help: "Refill health and hunger." },
    { name: "say", args: [{ name: "message", kind: "text" }], cat: "Players", admin: true, help: "Announce something to everyone." },
    // moderation
    { name: "kick", args: [player, reason], cat: "Moderation", admin: true, help: "Disconnect a player. They can come back after a minute." },
    { name: "ban", args: [anyone, reason], cat: "Moderation", admin: true, help: "Keep a player out of this world until /unban." },
    { name: "unban", aliases: ["pardon"], args: [anyone], cat: "Moderation", admin: true, help: "Let a banned player back in." },
    { name: "bans", args: [], cat: "Moderation", admin: true, help: "List who is banned." },
    { name: "mute", args: [player, { name: "minutes", kind: "number", opt: true }], cat: "Moderation", admin: true, help: "Stop a player chatting (10 minutes unless you say how long)." },
    { name: "unmute", args: [anyone], cat: "Moderation", admin: true, help: "Let a player chat again." },
    { name: "resetpw", args: [anyone], cat: "Moderation", admin: true, boss: true, help: "Give a player who forgot their password a temporary one." },
    { name: "op", args: [player], cat: "Moderation", admin: true, help: "Make a player a moderator of this world until they leave." },
    { name: "deop", args: [player], cat: "Moderation", admin: true, help: "Take that away again." },
    { name: "serverban", args: [anyone, reason], cat: "Moderation", admin: true, boss: true, help: "Keep an account out of every world on this server." },
    { name: "serverunban", args: [anyone], cat: "Moderation", admin: true, boss: true, help: "Let an account back onto the server." }
  ];
  var COMMANDS = TABLE;
  function argsOf(c, single) {
    return single && typeof c.sp === "object" && c.sp.args ? c.sp.args : c.args;
  }
  function helpOf(c, single) {
    return single && typeof c.sp === "object" && c.sp.help ? c.sp.help : c.help;
  }
  function usageWords(c, single = false) {
    return [{ t: `/${c.name}` }, ...argsOf(c, single).map((a) => {
      if (a.name === "set") return { t: "set" };
      return { t: a.opt ? "[{a}]" : "<{a}>", v: { a: typeof a.kind === "string" ? { t: a.name } : a.name } };
    })];
  }
  function usageOf(c, single = false) {
    const w = usageWords(c, single);
    return { t: w.map((_, i) => `{${i}}`).join(" "), v: Object.fromEntries(w.map((x, i) => [i, x])) };
  }
  function visibleCommands(s) {
    return COMMANDS.filter((c) => s.single ? !!c.sp : c.boss ? !!s.boss : !c.admin || s.admin);
  }

  // server/commands.ts
  var SAY = {
    later: m("Try again in a moment."),
    failed: m("That did not work. Try again in a moment."),
    here: m("You are already here."),
    notOnline: (name) => m('No player called "{name}" is online.', { name }),
    notSeen: (name) => m('Nobody called "{name}" has played here.', { name }),
    noWarp: (name) => m('There is no warp called "{name}". /warps lists them.', { name }),
    wentTo: (name) => m("Teleported to {place}.", { place: name })
  };

  // server/limits.ts
  var Bucket = class {
    constructor(burst, perSec) {
      this.burst = burst;
      this.perSec = perSec;
      this.left = burst;
    }
    left;
    at = 0;
    take(now, n = 1) {
      if (this.at) this.left = Math.min(this.burst, this.left + Math.max(0, now - this.at) / 1e3 * this.perSec);
      this.at = now;
      if (this.left < n) return false;
      this.left -= n;
      return true;
    }
  };
  var FREE_TRIES = 5;
  var FIRST_LOCK = 3e4;
  var LONGEST_LOCK = 15 * 6e4;
  var FORGET = 60 * 6e4;
  var PasswordGuard = class {
    byPair = /* @__PURE__ */ new Map();
    byAddr = /* @__PURE__ */ new Map();
    /** Seconds left to wait, or 0. */
    wait(name, ip, now) {
      const until = Math.max(this.byPair.get(`${name.toLowerCase()}|${ip}`)?.until ?? 0, this.byAddr.get(ip)?.until ?? 0);
      return until > now ? Math.ceil((until - now) / 1e3) : 0;
    }
    /** A wrong password: how many tries are left before the lock. */
    wrong(name, ip, now) {
      this.bump(this.byAddr, ip, FREE_TRIES * 4, now);
      return this.bump(this.byPair, `${name.toLowerCase()}|${ip}`, FREE_TRIES, now);
    }
    /** New characters per address: enough for a family, not for a script. */
    mayCreate(ip, now) {
      let b = this.births.get(ip);
      if (!b) {
        if (this.births.size > 5e3) this.births.clear();
        b = new Bucket(8, 1 / 300);
        this.births.set(ip, b);
      }
      return b.take(now);
    }
    births = /* @__PURE__ */ new Map();
    right(name, ip) {
      this.byPair.delete(`${name.toLowerCase()}|${ip}`);
    }
    bump(map, key2, free, now) {
      if (map.size > 5e3) {
        for (const [k, t3] of map) if (now - t3.last > FORGET || map.size > 6e3) map.delete(k);
      }
      let t2 = map.get(key2);
      if (!t2 || now - t2.last > FORGET) {
        t2 = { n: 0, until: 0, last: now };
        map.set(key2, t2);
      }
      t2.n++;
      t2.last = now;
      if (t2.n >= free) t2.until = now + Math.min(LONGEST_LOCK, FIRST_LOCK * 2 ** Math.floor((t2.n - free) / 2));
      return Math.max(0, free - t2.n);
    }
  };

  // server/validate.ts
  var MAX_SAVE = 96 * 1024;

  // server/core.ts
  var PRESENCE_MS = 5 * 6e4;
  var BAN_IP_MS = 7 * 24 * 36e5;
  function parseSeed(raw) {
    if (!raw) return Math.random() * 2147483647 | 0;
    if (/^-?\d+$/.test(raw)) return parseInt(raw, 10) | 0;
    let seed = 0;
    for (const ch of raw) seed = Math.imul(seed, 31) + ch.charCodeAt(0) | 0;
    return seed;
  }

  // server/directory.ts
  var DAY2 = 24 * 36e5;
  var IDLE_DAYS = 60;
  var NEVER_PLAYED_DAYS = 7;
  var PER_ADDRESS = 10;
  var PER_WEEK = 8;
  var TICKET_MS = 6e4;
  var MAX_LET_IN = 200;
  var oops = (error, msg2) => ({ error, msg: msg2 });
  var isError = (x) => "error" in x;
  var nameKey = (raw) => String(raw ?? "").normalize("NFC").trim().slice(0, 40).toLowerCase();
  var wait = (secs) => secs < 90 ? m("{n} seconds", { n: secs }) : minutesText(Math.ceil(secs / 60));
  var locked = (secs) => oops("slow", m("Too many wrong passwords. Try again in {time}.", { time: wait(secs) }));
  var nameTaken = (name) => oops("name", m("There is already a world called {name} here. Pick another name.", { name }));
  var worldsText = (n) => m(n === 1 ? "{n} world" : "{n} worlds", { n });
  var NO_ROOM = m("This server has no room for more worlds right now.");
  var Directory = class {
    constructor(store2, link, opts) {
      this.store = store2;
      this.link = link;
      this.opts = opts;
      for (const w of store2.worlds()) this.rows.set(w.id, w);
      if (!store2.note("started")) {
        const f = opts.first;
        this.put(this.fresh(cleanWorldName(f.name) || "Main World", f.mode, parseSeed(f.seed), ""));
        store2.putNote("started", this.now());
      }
    }
    rows = /* @__PURE__ */ new Map();
    tickets = /* @__PURE__ */ new Map();
    guard = new PasswordGuard();
    callers = /* @__PURE__ */ new Map();
    purging = /* @__PURE__ */ new Set();
    adminDigest = null;
    now() {
      return this.opts.now?.() ?? Date.now();
    }
    log(line) {
      this.opts.log?.(line);
    }
    put(w) {
      this.rows.set(w.id, w);
      this.store.putWorld(w);
    }
    fresh(name, mode2, seed, by) {
      return { id: `w${randomId(9)}`, name, mode: mode2, seed, genV: NEW_WORLD_GENV, by, made: this.now(), played: 0, max: this.opts.maxPlayers, who: [], at: 0 };
    }
    open(w) {
      return { id: w.id, name: w.name, mode: w.mode, seed: w.seed, genV: w.genV, max: w.max };
    }
    live() {
      return [...this.rows.values()].filter((w) => !w.gone);
    }
    /** Who is in a world (nobody, if it has not been heard from: it stopped without a word). */
    inside(w) {
      return this.now() - w.at < PRESENCE_MS * 2.5 ? w.who : [];
    }
    // --- over HTTP -------------------------------------------------------------------------
    /** Answer a request of the title screen; null = not one of ours. */
    async api(method, path, query, text, ip) {
      const run = method === "GET" ? this.reads[path] : method === "POST" ? this.writes[path] : void 0;
      if (!run) return null;
      if (!this.calls(ip)) return oops("slow", "Too many requests. Wait a few seconds.");
      if (method === "GET") return run(query);
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        return oops("no", "That did not work.");
      }
      if (!body || typeof body !== "object") return oops("no", "That did not work.");
      return run(body, ip);
    }
    calls(ip) {
      let b = this.callers.get(ip);
      if (!b) {
        if (this.callers.size > 5e3) this.callers.clear();
        b = new Bucket(120, 3);
        this.callers.set(ip, b);
      }
      return b.take(this.now());
    }
    reads = {
      "/worlds": () => this.list(),
      "/status": () => this.status(),
      "/name": (q2) => this.nameState(q2.get("n") ?? "")
    };
    writes = {
      "/signin": (b, ip) => this.signIn(b, ip),
      "/signout": (b) => this.signOut(b),
      "/me": async (b) => {
        const a = await this.who(b);
        return isError(a) ? a : this.me(a);
      },
      "/join": (b, ip) => this.join(b, ip),
      "/create": (b, ip) => this.create(b, ip),
      "/edit": (b) => this.edit(b),
      "/delete": (b) => this.remove(b),
      "/restore": (b) => this.restore(b)
    };
    info() {
      const o = this.opts;
      return { protocol: PROTOCOL, create: o.create, each: o.each, most: o.most, maxPlayers: o.maxPlayers, keepDays: o.keepDays };
    }
    list() {
      const worlds = this.live().map((w) => {
        const who = this.inside(w);
        return { id: w.id, name: w.name, mode: w.mode, by: w.by, players: who.length, max: w.max, who: who.slice(0, 12), played: w.played, ...w.pw ? { locked: true } : {} };
      });
      worlds.sort((a, b) => b.players - a.players || b.played - a.played || a.name.localeCompare(b.name));
      return { server: this.info(), worlds };
    }
    status() {
      const worlds = this.live().map((w) => ({ id: w.id, name: w.name, players: this.inside(w) }));
      return { protocol: PROTOCOL, players: worlds.flatMap((w) => w.players), worlds };
    }
    /** What someone needs to sign in as `raw` (asked while they type). */
    nameState(raw) {
      const a = this.store.account(nameKey(raw));
      if (a) return { need: "password", name: a.name };
      const msg2 = nameProblem(raw);
      return msg2 ? { need: "bad", name: raw.slice(0, 40), msg: msg2 } : { need: "new", name: raw.normalize("NFC").trim() };
    }
    // --- accounts --------------------------------------------------------------------------------
    async isBoss(a) {
      if (!this.opts.adminPassword || !a.admin) return false;
      return a.admin === await (this.adminDigest ??= digest(`admin:${this.opts.adminPassword}`));
    }
    keep(a) {
      this.store.putAccount(nameKey(a.name), a);
    }
    barred(a) {
      return a.barred ? oops("banned", a.barred.reason ? m("You are banned from this server: {reason}", { reason: a.barred.reason }) : m("You are banned from this server.")) : null;
    }
    /** The account a request comes from, by its sign-in token. */
    async who(b) {
      const a = this.store.account(nameKey(b.name));
      const t2 = a ? await checkToken(a, b.token, this.now()) : { ok: false };
      if (!a || !t2.ok) return oops("auth", "Sign in again.");
      if (t2.kept) this.keep(a);
      return this.barred(a) ?? a;
    }
    async me(a, token) {
      const boss = await this.isBoss(a);
      return { name: a.name, ...token ? { token } : {}, ...boss ? { admin: true } : {}, ...a.temp ? { temp: true } : {}, bin: this.bin(a, boss) };
    }
    async signIn(b, ip) {
      const now = this.now(), key2 = nameKey(b.name), pw = b.password;
      let a = this.store.account(key2);
      if (typeof pw !== "string" || !pw) return a ? oops("password", m("Enter the password for {name}.", { name: a.name })) : oops("new", "Choose a password for your new account.");
      const secs = this.guard.wait(key2, ip, now);
      if (secs) return locked(secs);
      if (a) {
        const right = pw.length <= 200 && await checkPassword(a.pw, pw);
        if (!right) {
          const left = this.guard.wrong(key2, ip, now);
          return oops("password", left > 0 ? m(left === 1 ? "Wrong password. {n} try left." : "Wrong password. {n} tries left.", { n: left }) : m("Wrong password. This name is locked here for a while."));
        }
        this.guard.right(key2, ip);
        const no = this.barred(a);
        if (no) return no;
      } else {
        const bad = nameProblem(String(b.name ?? ""));
        if (bad) return oops("name", bad);
        if (b.create !== true) return oops("new", m("Nobody is called {name} here yet. Press again to create that account.", { name: String(b.name).trim() }));
        const weak = passwordProblem(pw);
        if (weak) return oops("new", weak);
        if ((this.store.note("blocked") ?? []).some((x) => x.ip === ip && x.until > now)) return oops("banned", "New accounts can't be made from your network right now.");
        if (!this.guard.mayCreate(ip, now)) return oops("slow", "Too many new accounts from your network. Try again in a few minutes.");
        a = { name: String(b.name).normalize("NFC").trim(), created: now, pw: await hashPassword(pw), tokens: [] };
        if (this.store.account(key2)) return oops("name", "Someone else just took that name. Pick another one.");
        this.keep(a);
        this.log(`[account] ${a.name} is new here`);
      }
      const token = await issueToken(a, this.now());
      this.keep(a);
      return this.me(a, token);
    }
    async signOut(b) {
      const a = await this.who(b);
      if (!isError(a)) {
        await dropToken(a, String(b.token));
        this.keep(a);
      }
      return { ok: true };
    }
    // --- joining ---------------------------------------------------------------------------------
    find(b) {
      const w = this.rows.get(String(b.world ?? ""));
      return w && !w.gone ? w : oops("gone", "That world is not here any more.");
    }
    async join(b, ip) {
      const a = await this.who(b);
      if (isError(a)) return a;
      const w = this.find(b);
      if (isError(w)) return w;
      const key2 = nameKey(a.name), boss = await this.isBoss(a);
      if (w.pw && !boss && w.by !== a.name && !w.letIn?.includes(key2)) {
        if (typeof b.password !== "string" || !b.password) return oops("locked", m("{world} needs a password.", { world: w.name }));
        const now2 = this.now(), lock = `world ${w.id}`;
        const secs = this.guard.wait(lock, ip, now2);
        if (secs) return locked(secs);
        const pw = w.pw;
        if (b.password.length > 200 || !await checkPassword(pw, b.password)) {
          this.guard.wrong(lock, ip, now2);
          return oops("locked", "That is not the password for this world.");
        }
        this.guard.right(lock, ip);
        const still = this.rows.get(w.id);
        if (!still || still.gone || still.pw !== pw) return oops("gone", "That world just changed. Try again.");
        this.put({ ...still, letIn: [...still.letIn ?? [], key2].slice(-MAX_LET_IN) });
      }
      const most = this.opts.maxOpen;
      if (most && !this.inside(w).length && this.live().filter((x) => this.inside(x).length).length >= most) {
        return oops("busy", "Too many worlds are being played right now. Join one that has players, or try again later.");
      }
      const now = this.now();
      for (const [t2, x] of this.tickets) if (x.until < now) this.tickets.delete(t2);
      const ticket = randomId(24);
      this.tickets.set(ticket, { world: w.id, name: a.name, until: now + TICKET_MS });
      return { ticket };
    }
    /** Someone at a world's door with a ticket: who they are, or why not. Works once. */
    async redeem(ticket, world) {
      const t2 = this.tickets.get(ticket);
      this.tickets.delete(ticket);
      if (!t2 || t2.world !== world || t2.until < this.now()) return { code: "auth", msg: "That took too long. Join again." };
      const a = this.store.account(nameKey(t2.name));
      if (!a || a.barred) return { code: "banned", msg: "You are banned from this server." };
      const boss = await this.isBoss(a), w = this.rows.get(world);
      if (!w || w.gone) return { code: "gone", msg: "That world is not here any more." };
      return {
        who: { name: a.name, ...boss ? { boss } : {}, ...w.by === a.name ? { owner: true } : {}, ...a.temp ? { temp: true } : {} },
        world: this.open(w),
        at: this.now()
      };
    }
    // --- making, changing and deleting worlds ----------------------------------------------------------
    changed(id, a, boss) {
      return { ...this.list(), id, bin: this.bin(a, boss) };
    }
    taken(name, but) {
      return this.live().some((w) => w.id !== but && sameWorldName(w.name, name));
    }
    /** Room for one more? Asks before and after the slow part of making one. */
    room(a, boss, from) {
      const now = this.now(), all = [...this.rows.values()];
      const mine = all.filter((w) => w.by === a.name);
      if (!boss) {
        if (this.opts.create === "admins") return oops("no", "Only the admins of this server can make worlds.");
        if (mine.filter((w) => !w.gone).length >= this.opts.each) return oops("limit", m("You already have {worlds} here, the most one player can have. Delete one first.", { worlds: worldsText(this.opts.each) }));
        if (mine.filter((w) => now - w.made < 7 * DAY2).length >= Math.max(PER_WEEK, this.opts.each)) return oops("limit", "You have made a lot of worlds this week. Try again in a few days.");
        if (from && all.filter((w) => w.from === from && now - w.made < 7 * DAY2).length >= Math.max(PER_ADDRESS, this.opts.each)) return oops("limit", "Many worlds were made from your network this week. Try again in a few days.");
      }
      if (all.length < this.opts.most * 2 && this.live().length < this.opts.most) return null;
      const idle = this.live().filter((w) => w.by && !this.inside(w).length && now - (w.played || w.made) > (w.played ? IDLE_DAYS : NEVER_PLAYED_DAYS) * DAY2).sort((x, y) => (x.played || x.made) - (y.played || y.made))[0];
      if (!idle || all.length >= this.opts.most * 2) return oops("limit", NO_ROOM);
      this.put({ ...idle, gone: { at: now, by: "" }, who: [] });
      this.log(`[worlds] "${idle.name}" by ${idle.by} made way: nobody had played it for a long time`);
      return null;
    }
    async create(b, ip) {
      const a = await this.who(b);
      if (isError(a)) return a;
      const boss = await this.isBoss(a);
      const from = ip && ip !== "?" ? (await digest(`from:${ip}`)).slice(0, 16) : "";
      const bad = worldNameProblem(String(b.title ?? ""));
      if (bad) return oops("name", bad);
      const name = cleanWorldName(String(b.title));
      const pw = b.password;
      if (pw !== void 0 && (typeof pw !== "string" || passwordProblem(pw))) return oops("locked", passwordProblem(String(pw)) ?? m("That password can't be used."));
      if (this.taken(name)) return nameTaken(name);
      const secret = pw ? await hashPassword(pw) : void 0;
      if (this.taken(name)) return nameTaken(name);
      const full = this.room(a, boss, from);
      if (full) return full;
      const seed = String(b.seed ?? "").trim().slice(0, 64);
      const w = { ...this.fresh(name, b.mode === "creative" ? "creative" : "survival", parseSeed(seed), a.name), ...secret ? { pw: secret } : {}, ...from ? { from } : {} };
      this.put(w);
      this.log(`[worlds] ${a.name} made "${w.name}"`);
      return this.changed(w.id, a, boss);
    }
    /** The world a request is about, if its sender runs it. */
    async mine(b) {
      const a = await this.who(b);
      if (isError(a)) return a;
      const boss = await this.isBoss(a);
      const w = this.find(b);
      if (isError(w)) return w;
      return boss || w.by && w.by === a.name ? { a, boss, w } : oops("no", "Only the player who made this world can do that.");
    }
    async edit(b) {
      const r = await this.mine(b);
      if (isError(r)) return r;
      const set = b.set && typeof b.set === "object" ? b.set : {};
      const next = {};
      if (set.name !== void 0) {
        const bad = worldNameProblem(String(set.name));
        if (bad) return oops("name", bad);
        next.name = cleanWorldName(String(set.name));
        if (this.taken(next.name, r.w.id)) return nameTaken(next.name);
      }
      if (set.mode === "survival" || set.mode === "creative") next.mode = set.mode;
      if (set.max !== void 0) {
        if (!Number.isInteger(set.max) || set.max < 1 || set.max > this.opts.maxPlayers) return oops("no", m("Players: 1 to {n}.", { n: this.opts.maxPlayers }));
        next.max = set.max;
      }
      if (typeof set.password === "string") {
        const weak = passwordProblem(set.password);
        if (weak) return oops("locked", weak);
        next.pw = await hashPassword(set.password);
      }
      const w = this.find(b);
      if (isError(w)) return w;
      if (next.name && this.taken(next.name, w.id)) return nameTaken(next.name);
      const { pw: _pw, letIn: _in, ...open } = w;
      const row = set.password === null || next.pw ? { ...open, ...next } : { ...w, ...next };
      this.put(row);
      if (this.inside(row).length) await this.reach(() => this.link.settings(this.open(row)));
      return this.changed(row.id, r.a, r.boss);
    }
    async remove(b) {
      const r = await this.mine(b);
      if (isError(r)) return r;
      if (typeof b.confirm !== "string" || !sameWorldName(b.confirm, r.w.name)) return oops("name", "That is not the name of the world.");
      const { a, boss, w } = r;
      this.put({ ...w, gone: { at: this.now(), by: a.name, ...w.by !== a.name ? { boss: true } : {} }, who: [] });
      this.log(`[worlds] ${a.name} deleted "${w.name}"`);
      await this.reach(() => this.link.close(w.id, "gone", m("{world} was deleted by {name}.", { world: w.name, name: a.name })));
      return this.changed(w.id, a, boss);
    }
    bin(a, boss) {
      return [...this.rows.values()].filter((w) => w.gone && !this.purging.has(w.id) && (boss || w.by === a.name && !w.gone.boss)).map((w) => ({ id: w.id, name: w.name, by: w.by, until: w.gone.at + this.opts.keepDays * DAY2 })).sort((x, y) => y.until - x.until);
    }
    async restore(b) {
      const a = await this.who(b);
      if (isError(a)) return a;
      const boss = await this.isBoss(a), w = this.rows.get(String(b.world ?? ""));
      if (!w?.gone || !this.bin(a, boss).some((x) => x.id === w.id)) return oops("gone", "That world can't be brought back any more.");
      if (!boss && this.live().filter((x) => x.by === a.name).length >= this.opts.each) return oops("limit", m("You already have {worlds} here. Delete one first.", { worlds: worldsText(this.opts.each) }));
      if (this.live().length >= this.opts.most) return oops("limit", NO_ROOM);
      let name = w.name;
      for (let k = 2; this.taken(name); k++) name = `${[...w.name].slice(0, 19).join("")} (${k})`;
      const { gone: _gone, ...back } = w;
      this.put({ ...back, name, played: w.played ? this.now() : 0, made: w.played ? w.made : this.now() });
      this.log(`[worlds] ${a.name} restored "${name}"`);
      return this.changed(w.id, a, boss);
    }
    async reach(call) {
      try {
        await call();
      } catch (err) {
        this.log(`[worlds] a world did not answer: ${String(err)}`);
      }
    }
    /** When the next deleted world is due to go for good (null = none). */
    nextPurge() {
      const all = [...this.rows.values()].filter((w) => w.gone).map((w) => w.gone.at + this.opts.keepDays * DAY2);
      return all.length ? Math.min(...all) : null;
    }
    /** Remove deleted worlds whose time is up. */
    async purge() {
      const now = this.now();
      for (const w of [...this.rows.values()]) {
        if (!w.gone || w.gone.at + this.opts.keepDays * DAY2 > now || this.purging.has(w.id)) continue;
        this.purging.add(w.id);
        try {
          await this.link.purge(w.id);
          this.rows.delete(w.id);
          this.store.dropWorld(w.id);
          this.log(`[worlds] "${w.name}" is gone for good`);
        } catch (err) {
          this.log(`[worlds] could not remove "${w.name}": ${String(err)}`);
        }
        this.purging.delete(w.id);
      }
    }
    // --- what the worlds ask -----------------------------------------------------------------------------
    presence(id, names) {
      const w = this.rows.get(id);
      if (!w || w.gone) return;
      const now = this.now();
      this.put({ ...w, played: names.length || w.who.length ? now : w.played, who: names.slice(0, 200), at: now });
    }
    async passwd(name, old, pw, ip) {
      const key2 = nameKey(name), a = this.store.account(key2), now = this.now();
      if (!a) return { ok: false, msg: "That did not work." };
      const secs = this.guard.wait(key2, ip, now);
      if (secs) return { ok: false, msg: m("Too many tries. Wait {time}.", { time: wait(secs) }) };
      const bad = passwordProblem(pw);
      if (bad) return { ok: false, msg: bad };
      if (!await checkPassword(a.pw, old)) {
        this.guard.wrong(key2, ip, now);
        return { ok: false, msg: "The current password is wrong." };
      }
      a.pw = await hashPassword(pw);
      a.tokens = [];
      delete a.temp;
      const tok = await issueToken(a, this.now());
      this.keep(a);
      this.log(`[account] ${a.name} changed their password`);
      return { ok: true, msg: "Password changed. Other devices have to sign in again.", tok };
    }
    async resetPassword(name) {
      const a = this.store.account(nameKey(name));
      if (!a) return null;
      const pw = tempPassword();
      a.pw = await hashPassword(pw);
      a.tokens = [];
      a.temp = true;
      this.keep(a);
      return pw;
    }
    async admin(name, pw, ip) {
      const want = this.opts.adminPassword, now = this.now(), a = this.store.account(nameKey(name));
      if (!want || !a) return { ok: false, msg: "This server has no admin password set." };
      const secs = this.guard.wait("*admin*", ip, now);
      if (secs) return { ok: false, msg: m("Too many tries. Wait {time}.", { time: wait(secs) }) };
      const got = await digest(`admin:${pw}`);
      if (got !== await (this.adminDigest ??= digest(`admin:${want}`))) {
        this.guard.wrong("*admin*", ip, now);
        return { ok: false, msg: "Wrong password." };
      }
      this.guard.right("*admin*", ip);
      a.admin = got;
      this.keep(a);
      return { ok: true, msg: "You are now an admin of this server, in every world. /help shows the new commands; /logout ends it." };
    }
    async adminOff(name) {
      const a = this.store.account(nameKey(name));
      if (a?.admin) {
        delete a.admin;
        this.keep(a);
      }
    }
    async bar(name, by, reason2, on, ip) {
      const a = this.store.account(nameKey(name)), now = this.now();
      if (!a) return m('Nobody called "{name}" has an account here.', { name });
      if (!on) {
        if (!a.barred) return m("{name} is not banned from this server.", { name: a.name });
        delete a.barred;
        this.keep(a);
        return m("{name} can come back.", { name: a.name });
      }
      if (await this.isBoss(a)) return m("{name} is an admin of this server.", { name: a.name });
      a.barred = { by, at: now, ...reason2 ? { reason: reason2 } : {} };
      a.tokens = [];
      this.keep(a);
      const list = (this.store.note("blocked") ?? []).filter((x) => x.until > now);
      if (ip) this.store.putNote("blocked", [...list, { ip, until: now + 7 * DAY2 }].slice(-200));
      this.log(`[admin] ${by} banned ${a.name} from the server`);
      const msg2 = reason2 ? m("You were banned from this server by {name}: {reason}", { name: by, reason: reason2 }) : m("You were banned from this server by {name}.", { name: by });
      for (const w of this.live()) if (this.inside(w).includes(a.name)) await this.reach(() => this.link.kick(w.id, a.name, msg2));
      return m("{name} is banned from every world on this server.", { name: a.name });
    }
  };

  // src/i18n/index.ts
  var KEY = "harocraft.lang";
  var lang = "en";
  var table = /* @__PURE__ */ Object.create(null);
  var listeners = /* @__PURE__ */ new Set();
  function t(en, v) {
    const s = table[en] ?? (en.includes("##") ? en.slice(0, en.indexOf("##")) : en);
    return v ? fill(s, v, msg, lang === "zh" ? "\u3001" : ", ") : s;
  }
  function msg(x) {
    return typeof x === "string" ? t(x) : t(x.t, x.v);
  }
  var kept = /* @__PURE__ */ new WeakMap();
  var keep = (e) => {
    let k = kept.get(e);
    if (!k) {
      kept.set(e, k = {});
      e.setAttribute("data-t", "");
    }
    return k;
  };
  function put(e, en, v) {
    const x = keep(e).text = typeof en === "string" ? m(en, v) : en;
    e.textContent = msg(x);
    return e;
  }
  function putAttr(e, attr, en, v) {
    const x = (keep(e).attrs ??= {})[attr] = typeof en === "string" ? m(en, v) : en;
    e.setAttribute(attr, msg(x));
    return e;
  }
  function refresh() {
    for (const e of document.querySelectorAll("[data-t]")) {
      const k = kept.get(e);
      if (k?.text) e.textContent = msg(k.text);
      for (const a in k?.attrs) e.setAttribute(a, msg(k.attrs[a]));
    }
  }
  var wanted = "en";
  async function setLang(l, remember = true) {
    wanted = l;
    if (remember) try {
      localStorage.setItem(KEY, l);
    } catch {
    }
    const next = Object.assign(/* @__PURE__ */ Object.create(null), l === "zh" ? (await Promise.resolve().then(() => (init_zh(), zh_exports))).default : {});
    if (wanted !== l) return;
    const changed = lang !== l;
    lang = l;
    table = next;
    document.documentElement.lang = l === "zh" ? "zh-CN" : "en";
    if (!changed) return;
    refresh();
    for (const f of [...listeners]) f();
  }

  // src/ui/icons.ts
  var PAL = {
    w: "#f4ead4",
    W: "#ffffff",
    k: "#1c1511",
    g: "#6fb046",
    G: "#4a8030",
    b: "#8a5a33",
    B: "#5f3c20",
    s: "#c9d2da",
    S: "#8b97a3",
    y: "#ffd45e",
    Y: "#e09a2b",
    r: "#e2574a",
    R: "#9c2f27",
    c: "#8fd0ef",
    C: "#4d94c4",
    p: "#b98ae6",
    P: "#7a4db0",
    n: "#b8a88e",
    o: "#f08a3c"
  };
  var ART = {
    jump: [".......ww.......", "......wwww......", ".....wwwwww.....", "....wwwwwwww....", "...wwwwwwwwww...", "..wwwwwwwwwwww..", "..nnnnwwwwnnnn..", "......wwww......", "......wwww......", "......wwww......", "......nnnn......"],
    up: [".......cc.......", "......cccc......", ".....cccccc.....", "....cccccccc....", "...cccccccccc...", "..cccccccccccc..", "..CCCCccccCCCC..", "......cccc......", "......cccc......", "......cccc......", "......CCCC......"],
    down: ["......cccc......", "......cccc......", "......cccc......", "......cccc......", "..cccccccccccc..", "..CccccccccccC..", "...CccccccccC...", "....CccccccC....", ".....CccccC.....", "......CccC......", ".......CC......."],
    sneak: [".......wwww.....", ".......wwww.....", ".......wwww.....", ".......nwwn.....", "....wwwwww......", "...wwwwwwww.....", "..www.wwwwww....", "..ww..wwww.ww...", "......wwww......", "....wwwwwww.....", "...www...www....", "...ww.....ww....", "..www....www...."],
    dismount: ["..........ww....", "..........www...", "..wwwwwwwwwwww..", "..wwwwwwwwwwwww.", "..wwwwwwwwwwww..", "..........www...", "..........ww....", "................", "..bbbbbbbbbb....", ".bbbbbbbbbbbb...", ".BB........BB...", ".BB........BB..."],
    pause: ["...www....www...", "...www....www...", "...www....www...", "...www....www...", "...www....www...", "...www....www...", "...www....www...", "...www....www...", "...www....www...", "...nnn....nnn..."],
    chat: ["..wwwwwwwwwwww..", ".wwwwwwwwwwwwww.", ".wwwwwwwwwwwwww.", ".wwkkwwkkwwkkww.", ".wwkkwwkkwwkkww.", ".wwwwwwwwwwwwww.", ".wwwwwwwwwwwwww.", "..nnnwwwnnnnnn..", "....www.........", "...ww..........."],
    fly: [".ww..........ww.", "wwww........wwww", "wwwww.wwww.wwwww", "wwwwwwwwwwwwwwww", ".wwwwwwwwwwwwww.", "..nwwwwwwwwwwn..", "...nnwwwwwwnn...", "......wwww......", ".......ww......."],
    pick: ["..gggggggg......", "..gGggGggg......", "..bbbbbbbb......", "..bBbbbBbb.ww...", "..bbbBbbb.wwww..", "..bbbbbb.wwwww..", "..BBBBB.nnww....", ".......wnn......", "......ww........", ".....ww.........", "....ww..........", "....w..........."],
    fs: ["wwwww......wwwww", "wwwww......wwwww", "ww............ww", "ww............ww", "ww............ww", "................", "................", "ww............ww", "ww............ww", "ww............ww", "wwwww......wwwww", "nnnnn......nnnnn"],
    eye: [".....wwwwww.....", "...wwwwwwwwww...", "..wwwwkkkkwwww..", ".wwwwkkcckkwwww.", ".wwwwkkcckkwwww.", "..wwwwkkkkwwww..", "...wwwwwwwwww...", ".....nnnnnn....."],
    players: ["...ww......ww...", "..wwww....wwww..", "..wwww....wwww..", "...ww......ww...", ".wwwwww..wwwwww.", "wwwwwwwwwwwwwwww", "wwwwwwwwwwwwwwww", "nnnnnnnnnnnnnnnn"],
    attack: ["............ssss", "...........sWsSs", "..........sWsSs.", ".........sWsSs..", "........sWsSs...", ".......sWsSs....", "......sWsSs.....", ".bb..sWsSs......", "..bbsWsSs.......", "...bbsSs........", "...bbbs.........", "..bbybbb........", ".bb...bbb.......", ".b.....bb......."],
    use: [".....ww.........", ".....ww.ww......", ".....ww.ww.ww...", ".....ww.ww.ww...", ".....ww.ww.ww...", "..ww.wwwwwwww...", "..wwwwwwwwwww...", "..wwwwwwwwwww...", "...wwwwwwwwww...", "....wwwwwwwn....", ".....wwwwwn.....", ".....nnnnn......"],
    swap: ["..........ww....", "..........www...", "..wwwwwwwwwwww..", "..wwwwwwwwwwwww.", "..nnnnnnnnwwww..", "..........wnn...", "................", "....ww..........", "...www..........", "..wwwwwwwwwwww..", ".wwwwwwwwwwwww..", "..wwwwnnnnnnnn..", "...nnw.........."],
    bag: ["......kkkk......", ".....kkkkkk.....", ".....kk..kk.....", "...bbbbbbbbbb...", "..bbbbbbbbbbbb..", "..bBBBBBBBBBBb..", "..bbbbyyyybbbb..", "..bbbbyYYybbbb..", "..bbbbbyybbbbb..", "..bbbbbbbbbbbb..", "..bbbbbbbbbbbb..", "..BBBBBBBBBBBB..", "...BBBBBBBBBB..."],
    lock: [".....wwwwww.....", "....ww....ww....", "....ww....ww....", "....ww....ww....", "..yyyyyyyyyyyy..", "..yyyyykkyyyyy..", "..yyyyykkyyyyy..", "..yyyyyykyyyyy..", "..yyyyyyyyyyyy..", "..YYYYYYYYYYYY.."],
    run: [".........www....", ".........www....", "....wwww.ww.....", "...ww.wwwww.....", "......wwww.ww...", ".....wwwwwww....", ".....www........", "....wwwww.......", "..www..www......", ".www....ww......", ".ww.....www....."],
    heart: ["..rrrr..rrrr....", ".rWrrrrrrrrrr...", ".rrrrrrrrrrrr...", ".rrrrrrrrrrrr...", "..rrrrrrrrrr....", "...rrrrrrrr.....", "....RrrrrR......", ".....RrrR.......", "......RR........"],
    food: ["..yy............", ".yYyy...gg......", "..yy.y.gg.......", "..y..yygggyy....", "....yyygyyyyy...", "...yyyyyyyyyY...", "..yyyyyyyyyyY...", "..yyyyyyyyyYY...", "...yyyyyyyYY....", "....YYYYYYY....."],
    paw: ["....ww..ww......", "...wwww.www.....", ".w.wwww.www.ww..", "www.ww...w..www.", "www..........ww.", ".w..wwwwww...w..", "...wwwwwwww.....", "..wwwwwwwwww....", "..wwwwwwwwww....", "..nwwwnnwwwn....", "...nnn..nnn....."],
    coin: [".....gggggg.....", "....gWWggggg....", "...gWggggggGg...", "..gWggggggggGg..", "..gggggggggGGg..", "..ggggggggGGGg..", "...gggggGGGGg...", "....ggGGGGGg....", ".....GGGGGG....."],
    saddle: [".....bbbbbb.....", "...bbbbbbbbbb...", "..bbBbbbbbbBbb..", ".bbbbbbbbbbbbbb.", ".bBBBBBBBBBBBBb.", "..bb..yy..bb....", "..bb..yy..bb....", "..BB..yy..BB....", "......yy........", ".....yyyy.......", ".....y..y.......", ".....yyyy......."],
    bucket: ["....wwwwwwww....", "...w........w...", "..wssssssssssw..", "..sWWWWWWWWWWs..", "..sWWWWWWWWWWs..", "..SssssssssssS..", "...ssssssssss...", "...ssssssssSS...", "...ssssssssSS...", "....sssssSSS....", "....SSSSSSSS...."],
    shears: [".ss.........ss..", ".sss.......sss..", "..sss.....sss...", "...sss...sss....", "....sss.sss.....", ".....sssss......", "......kSk.......", ".....rrkrr......", "...rrr...rrr....", "..rr.r...r.rr...", "..r..r...r..r...", "..rrrr...rrrr..."],
    sit: [".....wwww.......", ".....wwww.......", ".....nwwn.......", "....wwwww.......", "....wwwww.......", "....wwwwwwwww...", "....wwwwwwwwww..", "...........www..", "..bbbbbbbbb.ww..", "..BBBBBBBBB.www.", "..BB.....BB.....", "..BB.....BB....."],
    play: ["...ww...........", "...wwww.........", "...wwwwww.......", "...wwwwwwww.....", "...wwwwwwwwww...", "...wwwwwwwwwwww.", "...wwwwwwwwwwww.", "...wwwwwwwwww...", "...wwwwwwww.....", "...wwwwww.......", "...wwww.........", "...nn..........."],
    worlds: ["..gggggggggggg..", ".gggGggggggGggg.", ".ggGgggGgggggGg.", ".bGbbGbbbGbbGbb.", ".bbbbbbbbbbbbbb.", ".bbBbbbbBbbbbbb.", ".bbbbbbbbbbBbbb.", ".bbbbBbbbbbbbbb.", ".BbbbbbbBbbbbBb.", ".bbBbbbbbbbbbbb.", "..BBBBBBBBBBBB.."],
    plus: ["......wwww......", "......wwww......", "......wwww......", "......wwww......", "..wwwwwwwwwwww..", "..wwwwwwwwwwww..", "..wwwwwwwwwwww..", "..nnnnwwwwnnnn..", "......wwww......", "......wwww......", "......nnnn......"],
    gear: ["......ssss......", "..ss..ssss..ss..", "..ssssssssssss..", "...ssssssssss...", "..ssss....ssss..", "sssss......sssss", "sssss......sssss", "..sss......sss..", "..ssss....ssss..", "...ssssssssss...", "..ssssssssssss..", "..SS..ssss..SS..", "......SSSS......"],
    keys: ["wwwwwwwwwwwwwwww", "wkkwkkwkkwkkwkkw", "wkkwkkwkkwkkwkkw", "wwwwwwwwwwwwwwww", "wkkkwkkwkkwkkkww", "wkkkwkkwkkwkkkww", "wwwwwwwwwwwwwwww", "wwwkkkkkkkkkkwww", "nnnkkkkkkkkkknnn", "nnnnnnnnnnnnnnnn"],
    video: [".wwwwwwwwwwwwww.", ".wkkkkkkkkkkkkw.", ".wkccccccccyykw.", ".wkccccccccyykw.", ".wkccgcccccccck.", ".wkcgggccgccckw.", ".wkgggggggggckw.", ".wkGGGGGGGGGGkw.", ".wwwwwwwwwwwwww.", "......nnnn......", "....wwwwwwww...."],
    sound: [".......ww....w..", "......www.w...w.", ".....wwww..w..w.", ".wwwwwwww...w.ww", ".wwwwwwww.w.w.ww", ".wwwwwwww.w.w.ww", ".wwwwwwww...w.ww", ".....wwww..w..w.", "......nww.w...w.", ".......nn....w.."],
    hand: [".....ww.........", ".....ww.........", ".....ww.........", ".....wwwwww.....", ".....wwwwwwww...", "..ww.wwwwwwww...", "..wwwwwwwwwww...", "...wwwwwwwwww...", "....wwwwwwwww...", "....nwwwwwwn....", ".....wwwwww.....", ".....nnnnnn....."],
    screen: [".wwwwwwwwwwwwww.", ".w............w.", ".w.rr......yy.w.", ".w.rr......yy.w.", ".w............w.", ".w............w.", ".w............w.", ".w.gggggggggg.w.", ".w............w.", ".wwwwwwwwwwwwww."],
    trophy: ["...yyyyyyyyyy...", ".yyyyWyyyyyyyyy.", ".y.yyWyyyyyYy.y.", ".y.yyWyyyyyYy.y.", ".yyyyyyyyyYYyyy.", "...yyyyyyyYYy...", "....yyyyyYYy....", ".....yyyYYy.....", ".......yY.......", ".......yY.......", ".....bbbbbb.....", "....BBBBBBBB...."],
    camera: [".....wwwwww.....", ".wwwwwwwwwwwwww.", ".wwwwwkkkkwwyyw.", ".wwwwkkcckkwwww.", ".wwwkkcWcckkwww.", ".wwwkkccccCkwww.", ".wwwwkkCCkkwwww.", ".wwwwwkkkkwwwww.", ".nnnnnnnnnnnnnn."],
    save: [".wwwwwwwwwwwww..", ".wCCWWWWWWCCwww.", ".wCCWWkkWWCCCww.", ".wCCWWkkWWCCCCw.", ".wCCCCCCCCCCCCw.", ".wCwwwwwwwwwwCw.", ".wCwnnnnnnnnwCw.", ".wCwwwwwwwwwwCw.", ".wCwnnnnnnnnwCw.", ".wwwwwwwwwwwwww."],
    export: [".......ww.......", "......wwww......", ".....wwwwww.....", "....wwwwwwww....", "......wwww......", "......wwww......", "......wwww......", "..ww..wwww..ww..", "..ww........ww..", "..ww........ww..", "..wwwwwwwwwwww..", "..nnnnnnnnnnnn.."],
    undo: ["......ww........", ".....www........", "....wwww........", "...wwwwwwwww....", "..wwwwwwwwwww...", "...wwwwwwwwwww..", "....wwww...nww..", ".....www....ww..", "......ww....ww..", "............ww..", "...wwwwwwwwwww..", "...wwwwwwwwww...", "...nnnnnnnnn...."],
    trash: [".....wwwwww.....", "..wwwwwwwwwwww..", "..nnnnnnnnnnnn..", "................", "...wwwwwwwwww...", "...wwkwwkwwkw...", "...wwkwwkwwkw...", "...wwkwwkwwkw...", "...wwkwwkwwkw...", "...wwkwwkwwkw...", "...wwwwwwwwww...", "....nnnnnnnn...."],
    door: ["...BBBBBBBBBB...", "...BbbbbbbbbB...", "...BbccbbccbB...", "...BbccbbccbB...", "...BbbbbbbbbB...", "...BbbbbbbbbB...", "...BbbbbbyybB...", "...BbbbbbyybB...", "...BbbbbbbbbB...", "...BbbbbbbbbB...", "...BbbbbbbbbB...", "...BBBBBBBBBB..."],
    mode: ["....pppppppp....", "...ppWppppppp...", "..ppWppppppppp..", "..pppppppppppP..", "..ppppppppppPP..", "...pppppppPPP...", "....PPpPPPPP....", "......yyyy......", "......YYYY......", "......yyyy......", ".......YY......."],
    sun: [".......yy.......", "..y....yy....y..", "...y........y...", ".....yyyyyy.....", "....yyWWyyyy....", "....yWWyyyyy....", "yy..yWyyyyyY..yy", "yy..yyyyyyyY..yy", "....yyyyyyYY....", "....yyyyyYYY....", ".....yYYYYY.....", "...y........y...", "..y....yy....y..", ".......yy......."],
    moon: ["......wwwww.....", "....wwwww.......", "...wwwww........", "..wwwwww........", "..wwwwww........", "..wnwwwww.......", "..wwwwwwww......", "..wwwnwwwwww..w.", "...wwwwwwwwwwww.", "....nwwwwwwwwn..", "......nnnnnn...."],
    search: ["....wwwww.......", "..ww.....ww.....", ".ww.......ww....", ".w..cc.....w....", ".w..c......w....", ".w.........w....", ".ww.......ww....", "..ww.....ww.....", "....wwwwwwwb....", ".........bbbb...", "..........bbbb..", "...........bbb.."],
    sort: [".ww......wwwwww.", ".ww......nnnnnn.", ".ww.............", ".ww......wwwww..", ".ww......nnnnn..", ".ww.............", "wwwwww...wwww...", ".wwww....nnnn...", "..ww............", ".........ww.....", ".........nn....."],
    hammer: ["..SssssssssS....", "..sWssssssss....", "..sssssssssSs...", "..SSSSSSSSSS....", "......bb........", "......bb........", "......bb........", "......bB........", "......bB........", "......bB........", "......BB........"],
    all: ["..wwww....wwww..", "..wwww....wwww..", "..wwww....wwww..", "..nnnn....nnnn..", "................", "..wwww....wwww..", "..wwww....wwww..", "..wwww....wwww..", "..nnnn....nnnn.."],
    refresh: [".....wwwwww..w..", "...wwwwwwwwwww..", "..www.....wwww..", "..ww.....wwwww..", ".ww.............", ".ww..........ww.", ".ww..........ww.", ".............ww.", "..wwwww.....ww..", "..wwww.....www..", "..wwwwwwwwwww...", "..n..wwwwww....."],
    more: [".www..www..www..", ".www..www..www..", ".www..www..www..", ".nnn..nnn..nnn.."],
    drop: ["..wwwwwwwwwwww..", "...wwwwwwwwww...", "....wwwwwwww....", ".....wwwwww.....", "......nnnn......"],
    link: [".........wwww...", "........ww..ww..", ".......ww....ww.", "......ww.....ww.", ".....wwwww..ww..", "....ww..ww.ww...", "...ww.ww..ww....", "..ww..wwwww.....", ".ww.....ww......", ".ww....ww.......", "..ww..ww........", "...wwww........."],
    phone: ["..kkkkkkkkkkkk..", ".kwwwwwwwwwwwwk.", ".kwccccccccccwk.", ".kwccccccccccwk.", ".kwccccccccccwk.", ".kwggggggggggwk.", ".kwggggggggggwk.", ".kwwwwwwwwwwwwk.", "..kkkkkkkkkkkk.."],
    tilt: [".....ww.........", "...wwwwww.......", "..www.www.......", ".www...ww.......", "................", "...cccccccccc...", "...cwwwwwwwwc...", "...cwwwwwwwwc...", "...cccccccccc...", ".......ww...www.", ".......www.www..", ".......wwwwww...", ".........ww....."]
  };
  var cache = /* @__PURE__ */ new Map();
  function icon(name, size, cls = "") {
    let src = cache.get(name);
    if (!src) {
      const rows = ART[name] ?? ART.all;
      src = document.createElement("canvas");
      src.width = src.height = 16;
      const x = src.getContext("2d");
      const dy = Math.floor((16 - rows.length) / 2);
      rows.forEach((row, y) => {
        for (let i = 0; i < Math.min(16, row.length); i++) {
          const col = PAL[row[i]];
          if (col) {
            x.fillStyle = col;
            x.fillRect(i, y + dy, 1, 1);
          }
        }
      });
      cache.set(name, src);
    }
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    c.className = `pix icon${cls ? ` ${cls}` : ""}`;
    c.setAttribute("aria-hidden", "true");
    c.getContext("2d").drawImage(src, 0, 0);
    if (size) {
      c.style.width = `${size}px`;
      c.style.height = `${size}px`;
    }
    return c;
  }

  // src/ui/dom.ts
  function el(tag, cls, parent, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== void 0) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function txt(tag, cls, parent, text) {
    return put(el(tag, cls, parent), text);
  }
  function key(parent, label, onClick, audio, cls = "", ico = "") {
    const b = el("button", `mc-btn${cls ? ` ${cls}` : ""}`, parent);
    b.type = "button";
    if (ico) b.appendChild(icon(ico));
    put(ico ? el("span", "btn-label", b) : b, label);
    b.addEventListener("mouseenter", () => audio.ui("hover"));
    b.onclick = () => {
      audio.ensure();
      audio.play("click");
      onClick();
    };
    return b;
  }
  function relabel(b, text) {
    put(b.querySelector(".btn-label") ?? b, text);
  }
  function closeKey(parent, onClose) {
    const b = el("button", "ctr-close", parent, "\u2715");
    b.type = "button";
    putAttr(b, "title", "Close");
    putAttr(b, "aria-label", "Close");
    b.onclick = onClose;
    return b;
  }

  // src/ui/PasswordBox.ts
  function passwordInput(parent, id, audio) {
    const wrap = el("div", "pw-wrap", parent);
    const input = el("input", "menu-input", wrap);
    input.type = "password";
    input.id = id;
    input.maxLength = 64;
    input.autocapitalize = "off";
    input.spellcheck = false;
    const eye = key(wrap, "Show", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      relabel(eye, show ? "Hide" : "Show");
      eye.setAttribute("aria-pressed", String(show));
    }, audio, "small pw-eye");
    eye.setAttribute("aria-pressed", "false");
    return input;
  }
  function showPasswordBox(root, audio, o) {
    document.getElementById("password-overlay")?.remove();
    const ov = el("div", "overlay net-overlay", root);
    ov.id = "password-overlay";
    const panel = el("div", "mc-panel pw-panel", ov);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    putAttr(panel, "aria-label", o.title);
    txt("h2", "panel-title", panel, o.title);
    txt("p", "pw-text", panel, o.text);
    const inputs = o.fields.map((f, i) => {
      const box = el("div", "field", panel);
      const l = txt("label", "field-label", box, f.label);
      const input = passwordInput(box, `pw-box-${i}`, audio);
      l.htmlFor = input.id;
      input.autocomplete = f.kind;
      return input;
    });
    const err = el("div", "mp-status err pw-err", panel);
    err.setAttribute("role", "status");
    const row = el("div", "menu-row", panel);
    let gone = false;
    const shut = () => {
      if (gone) return;
      gone = true;
      document.removeEventListener("keydown", onKey, true);
      for (const i of inputs) i.value = "";
      ov.remove();
      o.onClose();
    };
    const go = key(row, o.yes, () => {
      if (go.disabled) return;
      const values = inputs.map((i) => i.value);
      const empty = values.findIndex((v) => !v);
      if (empty >= 0) {
        inputs[empty].focus();
        return;
      }
      go.disabled = true;
      put(err, "One moment\u2026");
      err.classList.remove("err");
      void o.submit(values).then((bad) => {
        if (gone) return;
        go.disabled = false;
        if (bad === null) {
          shut();
          return;
        }
        put(err, bad);
        err.classList.add("err");
        inputs[0].select();
      });
    }, audio, "go");
    if (o.no) key(row, o.no, shut, audio);
    const onKey = (e) => {
      e.stopPropagation();
      if (e.key === "Escape" && o.no) {
        e.preventDefault();
        shut();
      }
      if (e.key === "Enter" && inputs.includes(e.target)) {
        e.preventDefault();
        const next = inputs[inputs.indexOf(e.target) + 1];
        if (next && !next.value) next.focus();
        else go.click();
      }
    };
    document.addEventListener("keydown", onKey, true);
    inputs[0]?.focus({ preventScroll: true });
    return shut;
  }

  // src/ui/HelpPanel.ts
  function showHelp(h) {
    document.getElementById("help-overlay")?.remove();
    const { single } = h.scope;
    const ov = el("div", "overlay net-overlay", h.root);
    ov.id = "help-overlay";
    const panel = el("div", "mc-panel help-panel", ov);
    panel.setAttribute("role", "dialog");
    putAttr(panel, "aria-label", "Commands");
    const head = el("div", "ctr-header", panel);
    txt("h2", "panel-title", head, "Commands");
    const search = el("input", "menu-input help-search", head);
    search.type = "search";
    putAttr(putAttr(search, "placeholder", "Find a command"), "aria-label", "Find a command");
    search.autocapitalize = "off";
    search.spellcheck = false;
    search.value = h.find ?? "";
    const shut = (then) => {
      document.removeEventListener("keydown", onKey, true);
      ov.remove();
      then?.();
    };
    closeKey(head, () => {
      h.audio.play("click");
      shut(h.onClose);
    });
    const list = el("div", "help-list", panel);
    const none = txt("div", "help-none hidden", panel, "No command like that.");
    const groups = [];
    for (const cat of CATEGORIES) {
      const cmds = visibleCommands(h.scope).filter((c) => c.cat === cat);
      if (!cmds.length) continue;
      const box = el("section", "help-group", list);
      txt("h3", "help-cat", box, cat);
      const rows = cmds.map((c) => {
        const b = el("button", "help-row", box);
        b.type = "button";
        const top = el("span", "help-top", b);
        const use = usageOf(c, single), help = helpOf(c, single);
        txt("span", "help-usage", top, use);
        if (c.admin && !single) txt("span", "help-admin", top, "Admin");
        txt("span", "help-text", b, help);
        b.onclick = () => {
          h.audio.play("click");
          shut(() => h.onPick(`/${c.name}`));
        };
        return { el: b, text: [c.name, ...c.aliases ?? [], msg(use), help, t(help), cat, t(cat)].join(" ").toLowerCase() };
      });
      groups.push({ box, rows });
    }
    txt("p", "help-foot", list, single ? "On a server there are more: friends, teleport requests, land claims and warps." : h.scope.boss ? "You are an admin of this server." : h.scope.admin ? "You moderate this world." : "Server owners: /login opens a box for the admin password.");
    const filter = () => {
      const q2 = search.value.trim().replace(/^\//, "").toLowerCase();
      let any = false;
      for (const g of groups) {
        let shown = 0;
        for (const r of g.rows) {
          const on = !q2 || r.text.includes(q2);
          r.el.classList.toggle("hidden", !on);
          if (on) shown++;
        }
        g.box.classList.toggle("hidden", !shown);
        any ||= shown > 0;
      }
      none.classList.toggle("hidden", any);
    };
    search.addEventListener("input", filter);
    search.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        list.querySelector(".help-group:not(.hidden) .help-row:not(.hidden)")?.click();
      }
    });
    filter();
    const onKey = (e) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        shut(h.onClose);
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const rows = [...list.querySelectorAll(".help-row")].filter((r) => !r.classList.contains("hidden"));
      const i = rows.indexOf(document.activeElement);
      e.preventDefault();
      if (e.key === "ArrowUp" && i <= 0) search.focus();
      else rows[Math.min(rows.length - 1, e.key === "ArrowUp" ? i - 1 : i + 1)]?.focus();
    };
    document.addEventListener("keydown", onKey, true);
    if (!document.documentElement.classList.contains("touch-ui")) setTimeout(() => search.focus({ preventScroll: true }), 0);
    return () => shut();
  }

  // src/ui/NetStatus.ts
  var NetStatus = class {
    constructor(root, audio) {
      this.root = root;
      this.audio = audio;
      this.tag = el("div", "net-tag hidden", root);
      this.tag.setAttribute("role", "status");
      el("i", "net-dots", this.tag);
      this.tagText = el("span", "", this.tag);
      this.asks = el("div", "net-asks", root);
    }
    tag;
    tagText;
    asks;
    since = 0;
    shown = "";
    lost = null;
    cards = /* @__PURE__ */ new Map();
    reconnecting(on) {
      this.lost?.remove();
      this.lost = null;
      this.since = on ? Date.now() : 0;
      this.shown = "";
      this.tag.classList.toggle("hidden", !on);
      if (on) this.update();
    }
    /** It has been too long: keep trying, or go. */
    gaveUp(unsaved, onRetry, onLeave) {
      this.reconnecting(false);
      const ov = this.lost = el("div", "overlay net-overlay", this.root);
      ov.id = "net-lost";
      const panel = el("div", "mc-panel confirm-panel", ov);
      panel.setAttribute("role", "alertdialog");
      putAttr(panel, "aria-label", "Connection lost");
      txt("h2", "panel-title confirm-title", panel, "Connection lost");
      txt("div", "confirm-msg", panel, "The server can't be reached right now.");
      txt("div", "confirm-detail", panel, unsaved ? "What you did since it dropped is kept here and sent when it comes back. If you leave now, it is lost." : "Everything you did is saved on the server.");
      const row = el("div", "menu-row", panel);
      const again = key(row, "Keep Trying", () => {
        ov.remove();
        this.lost = null;
        onRetry();
      }, this.audio, "go");
      key(row, "Back to Title", () => {
        ov.remove();
        this.lost = null;
        onLeave();
      }, this.audio, "danger");
      setTimeout(() => again.focus({ preventScroll: true }), 0);
    }
    ask(id, text, secs, keys, yes, no) {
      this.cards.get(id)?.el.remove();
      const card = el("div", "mc-panel net-ask", this.asks);
      card.setAttribute("role", "alertdialog");
      putAttr(card, "aria-label", text);
      txt("div", "net-ask-text", card, text);
      const row = el("div", "net-ask-row", card);
      const done = (then) => () => {
        this.cards.delete(id);
        card.remove();
        then();
      };
      const c = { el: card, left: card, until: Date.now() + secs * 1e3, yes: done(yes), no: done(no) };
      key(row, keys ? "Accept (Y)" : "Accept", () => c.yes(), this.audio, "go small");
      key(row, keys ? "Decline (N)" : "Decline", () => c.no(), this.audio, "small");
      c.left = el("span", "net-ask-left", row);
      this.cards.set(id, c);
      this.audio.ui("created");
      this.update();
    }
    /** The newest question, answered by a key press. */
    answer(yes) {
      const c = [...this.cards.values()].pop();
      if (!c) return false;
      if (yes) c.yes();
      else c.no();
      return true;
    }
    /** The question was answered another way (typed). */
    settled(id) {
      this.cards.get(id)?.el.remove();
      this.cards.delete(id);
    }
    settleAll() {
      for (const id of [...this.cards.keys()]) this.settled(id);
    }
    update() {
      const now = Date.now();
      if (this.since) {
        const s = Math.floor((now - this.since) / 1e3);
        const say = s < 4 ? t("Reconnecting\u2026") : t("Reconnecting\u2026 {n} s", { n: s });
        if (say !== this.shown) {
          this.shown = say;
          this.tagText.textContent = say;
        }
      }
      for (const [id, c] of this.cards) {
        const s = Math.ceil((c.until - now) / 1e3);
        if (s <= 0) {
          this.settled(id);
          continue;
        }
        const left = t("{n} s", { n: s });
        if (c.left.textContent !== left) c.left.textContent = left;
      }
    }
    dispose() {
      this.tag.remove();
      this.asks.remove();
      this.lost?.remove();
    }
  };

  // ../../harness/ln-fake.ts
  var mineLS = /* @__PURE__ */ new Map();
  var sp = Storage.prototype;
  var gi = sp.getItem;
  var si = sp.setItem;
  sp.getItem = function(k) {
    return k === "voxelcraft-servers" ? mineLS.get(k) ?? null : gi.call(this, k);
  };
  sp.setItem = function(k, v) {
    if (k === "voxelcraft-servers") mineLS.set(k, v);
    else si.call(this, k, v);
  };
  var q = new URLSearchParams(location.search);
  localStorage.setItem("harocraft.lang", q.get("lang") ?? "zh");
  var realTok = "";
  if (q.has("in")) localStorage.setItem("voxelcraft-servers", JSON.stringify({ list: [{ address: "wss://play.example.com", name: "Haro", token: "T" }, { address: "192.168.1.23", label: "Living room" }, { address: "old.example.com" }, { address: "down.example.com", label: "Tom's server" }] }));
  var mem = { a: /* @__PURE__ */ new Map(), w: /* @__PURE__ */ new Map(), n: /* @__PURE__ */ new Map() };
  var store = { account: (k) => mem.a.get(k), putAccount: (k, a) => mem.a.set(k, a), worlds: () => [...mem.w.values()], putWorld: (w) => mem.w.set(w.id, w), dropWorld: (i) => mem.w.delete(i), note: (k) => mem.n.get(k), putNote: (k, v) => mem.n.set(k, v) };
  var nop = async () => {
  };
  var d = new Directory(store, { settings: nop, close: nop, purge: nop, kick: nop }, { adminPassword: "boss", create: "everyone", each: 3, most: 100, maxPlayers: 16, first: { name: "Main World", mode: "survival" } });
  {
    const rows = d.rows, w = [...rows.values()][0];
    rows.delete(w.id);
    mem.w.clear();
    w.id = "w-main";
    rows.set(w.id, w);
    mem.w.set(w.id, w);
  }
  var post = async (p, b) => await d.api("POST", p, new URLSearchParams(), JSON.stringify(b), "x" + Math.random());
  var ready = (async () => {
    if (q.has("none")) {
      mem.w.clear();
      return;
    }
    const mk = async (n) => {
      const m3 = await post("/signin", { name: n, password: "test-pw", create: true });
      return { name: n, token: m3.token };
    };
    const haro = await mk("Haro"), mia = await mk("Mia"), long = await mk("LongestNameEver1");
    const add = async (a, title, more = {}) => (await post("/create", { ...a, title, ...more })).id;
    const main = [...mem.w.keys()][0];
    d.presence(main, ["Mia", "Tom", "LongestNameEver1"]);
    const c = await add(haro, "Skyblock Friends", { password: "abcd" });
    d.presence(c, ["Ann"]);
    d.presence(c, []);
    const m2 = await add(mia, "\u5C0F\u7C73\u7684\u521B\u9020\u4E16\u754C", { mode: "creative" });
    d.presence(m2, ["Mia"]);
    const b = await add(haro, "Old Castle");
    await post("/delete", { ...haro, world: b, confirm: "Old Castle" });
    await add(long, "A Very Long World Name 24", { mode: "creative", password: "abcd" });
    if (q.has("many")) for (let i = 0; i < 10; i++) {
      const u = await mk(`P${i}x`);
      await add(u, `World number ${i}`);
    }
    realTok = haro.token;
    if (q.has("admin")) await d.admin("Haro", "boss", "x");
    window.__main = main;
  })();
  var real = window.fetch.bind(window);
  window.fetch = async (u, o = {}) => {
    const url = new URL(typeof u === "string" ? u : u.url ?? String(u), location.href);
    if (!url.hostname.endsWith("example.com")) return real(u, o);
    await ready;
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 60));
    if (url.hostname.startsWith("down") || q.has("down")) throw new TypeError("failed");
    if (url.hostname.startsWith("old")) {
      if (url.pathname === "/status") return Response.json({ protocol: 5, players: [] });
      throw new TypeError("cors");
    }
    return Response.json(await d.api(o.method ?? "GET", url.pathname, url.searchParams, (o.body ?? "").replace('"token":"T"', `"token":"${realTok}"`), "1.2.3.4"));
  };
  document.addEventListener("DOMContentLoaded", () => {
  });
  (async () => {
    const act = q.get("act");
    if (!act) return;
    await ready;
    const wait2 = (ms) => new Promise((r) => setTimeout(r, ms));
    while (!document.querySelector(".nav-mp")) await wait2(50);
    for (const step of act.split("|")) {
      if (/^\d+$/.test(step)) {
        await wait2(+step);
        continue;
      }
      const [sel, val] = step.startsWith("text:") ? [step] : step.split("=");
      const find = () => sel.startsWith("text:") ? [...document.querySelectorAll(".mp-card button")].find((b) => b.textContent.includes(sel.slice(5))) : document.querySelector(sel);
      for (let i = 0; i < 80 && (!find() || find().disabled); i++) await wait2(50);
      const e = find();
      if (!e) {
        document.title = `no ${sel}`;
        console.error("no", sel);
        return;
      }
      if (val !== void 0) {
        e.value = val;
        e.dispatchEvent(new Event("input", { bubbles: true }));
      } else e.click();
      await wait2(60);
    }
  })();
  var quiet = new Proxy({}, { get: () => () => {
  } });
  window.__ln = {
    async help(admin = true) {
      await setLang(q.get("lang") ?? "zh", false);
      showHelp({ root: document.getElementById("app") ?? document.body, audio: quiet, scope: { single: false, admin, boss: admin }, onPick() {
      }, onClose() {
      } });
    },
    async pw() {
      await setLang(q.get("lang") ?? "zh", false);
      showPasswordBox(document.getElementById("app") ?? document.body, quiet, {
        title: m("Change password"),
        text: m("For {name} on this server. Other devices will have to sign in again.", { name: "Haro" }),
        yes: m("Save"),
        no: m("Cancel"),
        fields: [{ label: m("Current password"), kind: "current-password" }, { label: m("New password"), kind: "new-password" }],
        submit: async () => m("The current password is wrong."),
        onClose() {
        }
      });
    },
    async ask() {
      await setLang(q.get("lang") ?? "zh", false);
      new NetStatus(document.getElementById("app") ?? document.body, quiet).ask("1", m("{name} wants to teleport to you", { name: "Tom" }), 55, q.has("touch") ? "" : "yn", () => {
      }, () => {
      });
    }
  };
  (async () => {
    const scene = q.get("scene");
    if (!scene) return;
    const w = window;
    while (!(w.__game && w.__game.state === "playing")) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 500));
    const g = w.__game;
    const say = (t2, v) => g.chat.add(null, { t: t2, v });
    say("{name} joined the game", { name: "Tom" });
    say("{name} set the time to {time}", { name: "Haro", time: { t: "noon##time" } });
    say("Home set at {place}. Use /home to come back.", { place: "-16, 69, 207" });
    say("This land is yours now: {size}, from the bottom to the sky. Let friends in with /trust and their name.", { size: { t: "{w} by {d} blocks around {x}, {z}", v: { w: 13, d: 13, x: -16, z: 207 } } });
    g.chat.add("Tom", "hello! \u4E00\u8D77\u53BB\u4E0B\u754C\u5417?");
    g.chat.add({ t: "{name} \u2192 you", v: { name: "\u5C0F\u660E" } }, "\u5728\u54EA\u91CC");
    const line = { chat: "", cmd: "/t", give: "/give iron_", mode: "/gamemode " };
    if (scene in line) {
      g.openChat(true);
      const i = document.querySelector(".chat-input input");
      i.value = line[scene];
      i.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (scene === "help") w.__ln.help();
    else if (scene === "ask") w.__ln.ask();
    else if (scene === "pw") {
      await w.__ln.pw();
      for (const i of document.querySelectorAll(".pw-panel input")) i.value = "abcd";
      document.querySelector(".pw-panel .go").click();
    }
  })();
})();
