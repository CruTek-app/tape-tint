<p align="center"><img src="pictures/crutek-logo.png" alt="CruTek" width="120"></p>

# Tape with tint by CruTek

A free mod (a kind of plugin) for Claude Code **on a Mac**. It is [Tape](https://github.com/CruTek-app/tape), the slim strip above the prompt, plus a terminal background tinted to match: green, yellow or red.

Website: [crutek.app/tape](https://crutek.app/tape/)

> **Mac only.**
> - Seen working in Apple's **Terminal** app.
> - The terminal panel inside the Claude desktop app keeps its own background. The bars still show there.
> - Other Mac terminals have not been tried.
> - **Windows is not supported.** Regular [Tape](https://github.com/CruTek-app/tape) works on Windows.
> - The gray band behind the messages you sent stays gray.

![Three terminal windows with green, yellow and red backgrounds, each with the strip above the prompt](pictures/colors.png)

The pictures here are stand-ins: the mod's own strip with made-up numbers, on the mod's background colors, drawn outside Terminal.

## Install

You need Claude Code already working in Terminal. Paste this one line, then start a new Claude Code chat:

```
claude plugin install tape-tint --marketplace CruTek-app/tape-tint
```

Or download this repository, name the folder `tape-tint`, put it in your home folder, and keep it there:

```
claude plugin install tape-tint --marketplace ~/tape-tint
```

Its tests, and an install from a folder, were run with Claude Code 2.1.347.

**Use this in place of Tape, not beside it.** Both draw a strip and both answer `/tape`. If you have Tape, turn it off first:

```
claude plugin disable tape@crutek
```

The same goes for [Tint](https://github.com/CruTek-app/tint): it and this mod both color the background.

## The colors

| Background | Chat size |
| --- | --- |
| **Green** `#0A2211` | under 300,000 tokens |
| **Yellow** `#2C2300` | 300,000 to 400,000 |
| **Red** `#1A0707` | over 400,000. Time to compact (type `/compact`) |

The strip and the background follow the same marks. These start higher than regular Tape's (200,000, 300,000 and 400,000).

`/clear` goes back to green. After a compact the color stays until the next reply. When the chat ends, your own background color comes back.

## What the strip says

| Part | What it means |
| --- | --- |
| **Chat** | How full the chat is, and its size. `152k` means 152,000 tokens |
| **5h**, **7d** | How much of your 5-hour and weekly limits you have **used** |
| **warm 53m** | Claude still has your chat ready, for 53 more minutes. The next message costs less |
| **cold** | That time has run out. The next message costs more |
| **No reading yet** | No number to show. It fills in after a reply |

Press **Show**, or type `/tape`, to open it. You get the reset times, the room left, how long the chat has been idle, and about what the next message costs on each model. Those are estimates at list price, not a bill.

![The strip opened, with reset times, room left and the cost of the next message](pictures/opened.png)

In a narrow window it folds onto two rows:

![The strip folded in a narrow window](pictures/narrow.png)

With Remote Control, `/tape` typed on a phone or tablet is answered in words, and `/tape more` gives every fact.

## Off switches

| Type | What it does |
| --- | --- |
| `/tape bg off` | Turns the background color off and keeps the strip. Remembered for every chat; other open chats follow at their next update |
| `/tape bg on` | Color on again |
| `/tape bg` | Says whether it is on |
| `/tape` | Opens or folds the strip |

To turn the whole mod off: `claude plugin disable tape-tint@crutek-tape-tint`.

## Settings

In Claude Code, type `/plugin configure tape-tint@crutek-tape-tint`.

| Setting | Starts at | What it does |
| --- | --- | --- |
| Chat bar is full at (`chatFull`) | 500,000 | The chat size that reads 100% |
| Red above (`redAbove`) | 400,000 | Above this it is red |
| Yellow from (`yellowFrom`) | 300,000 | From this it is yellow. Below it, green |

If your model holds less than the full mark, the model's own size is used, and yellow and red move down too when red would no longer fit.

## Update

In Terminal, outside Claude Code:

```
claude plugin marketplace update crutek-tape-tint
claude plugin update tape-tint@crutek-tape-tint
```

Then restart Claude Code.

## Remove

First type `/tape bg off`, or close your Claude Code chats, so your tabs get their own color back. Then:

```
claude plugin uninstall tape-tint@crutek-tape-tint
claude plugin marketplace remove crutek-tape-tint
```

If a tab is still tinted (a chat that was cut off can leave it so), close that tab.

## What it reads, what it keeps, what it sends

- **Reads:** the figures Claude Code already has about the chat (size, your limits, the cache, the model, when it last answered), the `TERM_PROGRAM` and `OS` environment variables, and the name of this tab's terminal device (it runs `ps` for that). It does not read your messages or your files.
- **Changes:** this tab's background color. In Terminal it uses AppleScript (`osascript`), and macOS may ask you to allow that. If that fails, it writes a standard color code to this tab instead.
- **Keeps,** in Claude Code's storage for plugins on your computer: whether you turned the color off, and each tinted tab's own color so it can be put back.
- **Sends:** nothing. It opens no connection and asks no model.

The prices are in one table, `hooks/prices.ts`, with the page they came from and the date they were read.

## Check your own copy

In this folder:

```
claude plugin validate .
claude plugin test .
python3 tests/pty_test.py
```

The last one checks the color codes against a stand-in terminal that the test makes itself.

## License

[MIT](LICENSE). You can use it, change it and share it. Keep the license with it.

Tape with tint is independent. It is not made by Anthropic, the company that makes Claude Code.

Thanks to Ribbon by Jay E (https://github.com/robonuggets/ribbon), which showed us how handy a strip above the prompt can be.
