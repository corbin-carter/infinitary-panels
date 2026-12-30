# Two panels for Infinitary

Two panels for the side of your [Infinitary](https://getinfinitary.com/) window. Your own first mate can build both from this repository, as panels of your own. The pictures show made-up accounts and computers.

## Intelligence quota

How much is left on each AI account you connected to Infinitary.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="pictures/intelligence-quota-light.png">
  <img src="pictures/intelligence-quota-dark.png" width="320" alt="Three made-up accounts. Each has a circle around its logo that shows what is left, a list of its limits with the percent left and the reset time, and a line chart of how one limit went down against an even pace.">
</picture>

- The circle is fuller when more is left. The short line across it marks where an even pace would be now.
- Each limit has its own row, with the percent left and when it resets.
- Press a limit to put it in the circle and to see how it went down over time. Press it again to fold the chart away.

## Computers

How busy each computer in your Infinitary is.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="pictures/computers-light.png">
  <img src="pictures/computers-dark.png" width="320" alt="Four made-up computers. Three show processor, memory and storage bars, one of them also a two-hour temperature line, and one is offline and shows only its memory and storage sizes.">
</picture>

- Processor, memory and storage in use, for the computer your first mate lives on and each computer you paired.
- An offline computer keeps showing its sizes.
- If you fill in one settings file: the processor's name, its real cores, a benchmark score, and one Linux computer's temperature over the last two hours.

## Add them to your Infinitary

Send your first mate this message. You need no GitHub account for it.

```text
Build two personal panels of my own, Intelligence quota and Computers, from the public GitHub repository https://github.com/corbin-carter/infinitary-panels

Do this as crewmate work on my own panels, in my personal workspace. Do not add them as panels from a git address or a folder: Infinitary refuses that for these two, because each has background code in a server.ts file.

In the task:
1. Clone the repository with git over https into the task's temporary folder.
2. Read README.md, then read both server.ts files and tell me in plain words what they do on my computer.
3. Copy the folders intelligence-quota and computers into my personal workspace with every file in them, server.ts included. If I already have a panel folder with one of those names, stop and ask me first.
4. Fill in computers/settings.ts for my own computers, following "Fill in your own computers" in the README. Ask me for what you cannot find out. Set MEASURED to null if I have no Linux computer to measure.
5. Run the panel check on each panel, place both on my left rail, and tell me what does not work on my computers.
```

### Why not add them straight from the address

Infinitary can add a panel straight from a public git address, but not these two:

- It refuses any panel that comes with background code, a `server.ts` file. Only panels built in your own workspace may run some. Without that code, the quota chart would have no history, and Computers would have no temperature.
- It looks for one panel at the top of a repository. This one holds two, each in its own folder.

### What the background code does

**The background code runs on your computer with the same rights as Infinitary itself**, so read it first, or have it explained as step 2 of the message asks. It contacts no website.

- `intelligence-quota/server.ts` asks Infinitary for its latest quota reading once a minute and saves it in the panel's own storage. Infinitary keeps only the latest reading, so the chart needs this.
- `computers/server.ts` does nothing until `computers/settings.ts` names a computer to measure. Then it reads that computer's temperature sensors every 2 seconds and its disk size once an hour. It uses SSH only if you name an SSH connection there.

## What will not work by itself

**Intelligence quota**

- It shows only accounts connected to your Infinitary, and only the limits Infinitary can read for them.
- The chart starts empty. It fills from the moment you add the panel, and only while Infinitary is running.
- Claude, Codex and Antigravity have logos. Any other account shows its first letter.

**Computers**

- Processor names, real cores and scores are missing until you fill them in. Until then each computer shows its thread count.
- Temperature works for one computer only. It must run Linux, your first mate must live on it, and it must report both a processor and a graphics temperature under `/sys/class/hwmon`. It does not work on a Mac or on Windows.
- Storage shows only where Infinitary reads the computer's disk and runs in English, because the panel looks for the disk by its English name, "Startup disk". The storage check for the one measured computer works in any language.

The panels were made and checked with Infinitary 0.8.23. Later changes here do not reach your copy by themselves; ask your first mate to bring them over.

## Fill in your own computers

Everything about specific computers is in `computers/settings.ts`. What it holds now is made up and matches no real computer. Your first mate can do these steps for you.

**Names, cores and scores**

1. Look at the panel for each computer's name, and copy it exactly, capitals and spaces included.
2. In `COMPUTERS`, replace the examples with one line per computer: its name, then `chip` and `cores`.
3. If you want a score beside the name, look up your processor on a benchmark site such as [PassMark](https://www.cpubenchmark.net/) and add `score`. Add `estimated: true` if the number is your guess.
4. If the drawing is wrong, set `icon` to `"laptop"`, `"desktop"`, `"tower"` or `"console"`.

**One Linux computer's temperature and disk**

1. If you have no such computer, replace the whole `MEASURED` value with `null` and stop here.
2. Set `label` to the computer's name in the panel, and `hostname` to what the command `uname -n` prints on it.
3. List its sensors with this command:

   ```sh
   for d in /sys/class/hwmon/hwmon*; do echo "$(cat "$d/name"): $(cd "$d" && ls | grep '^temp.*_input$' | tr '\n' ' ')"; done
   ```

   Each line is a driver and its files. A file holds thousandths of a degree, so `45000` is 45 °C. Put the right pairs in `sensors`. `processor` and `graphics` are both needed; delete `memory` or `drive` if there is none.
4. Set `limits` to the temperatures your own parts are rated for. The examples are not advice.
5. Leave `ssh` and `fanLog` as `null`, unless the notes beside them in the file fit your setup.

## Licence

The panels are under the [MIT License](LICENSE): you may use, change and share them if you keep its notice. The logos come from another project, also under the MIT License; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
