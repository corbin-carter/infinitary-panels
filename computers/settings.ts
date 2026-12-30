// The one file to change for your own computers. Everything in it is made up: the names match no real computer, so
// until you fill it in the panel still draws every computer Infinitary reads, only without a chip name, a score or a
// temperature. README.md, "Fill in your own computers", has the steps.

export type ComputerFacts = {
  /** The processor's name, as the panel should show it. */
  chip: string;
  /** Its real cores, not threads. */
  cores: number;
  /** Optional: a benchmark score, such as PassMark's CPU Mark for the chip. 24000 shows as 24k. */
  score?: number;
  /** Set to true when the score is your estimate: it then shows as ~24k. */
  estimated?: boolean;
  /** Optional: which drawing to use. Without it, the computer's name decides, and an unknown name draws a screen. */
  icon?: "laptop" | "desktop" | "tower" | "console";
};

/** By the computer's name, exactly as the panel shows it. One not listed shows its thread count. */
export const COMPUTERS: Partial<Record<string, ComputerFacts>> = {
  "Example laptop": { chip: "Example Chip L8", cores: 8, score: 24_000, icon: "laptop" },
  "Example tower": { chip: "Example Chip T10", cores: 10, score: 31_000, estimated: true, icon: "tower" },
};

export type Sensor = "processor" | "graphics" | "memory" | "drive";
type Limits = { warm: number; hot: number };

export type Measured = {
  /** The computer's name, exactly as the panel shows it. */
  label: string;
  /** What the command `uname -n` prints on that computer. */
  hostname: string;
  /**
   * Only for storage, and only when your first mate lives on another computer: a name from that computer's SSH
   * settings that connects without asking for a password. null means no SSH is ever used.
   */
  ssh: string | null;
  /**
   * Where each temperature is, as [driver, input] under /sys/class/hwmon: the text in a sensor folder's `name` file,
   * and the file in that folder to read. The processor and the graphics chip are both needed. Leave out the others
   * if the computer has none.
   */
  sensors: Partial<Record<Sensor, [driver: string, input: string]>>;
  /** In °C: where the line turns yellow, and where it turns red. Look up what your own parts are rated for. */
  limits: { chip: Limits; memory: Limits; drive: Limits };
  /** Only on SteamOS: the path of its fan controller's log, which fills in the first two hours. null anywhere else. */
  fanLog: string | null;
};

/** The one Linux computer whose temperature and home disk the panel reads itself. Set it to null to read none. */
export const MEASURED: Measured | null = {
  label: "Example tower",
  hostname: "example-tower",
  ssh: null,
  sensors: {
    processor: ["example-cpu", "temp1_input"],
    graphics: ["example-gpu", "temp1_input"],
    memory: ["example-gpu", "temp2_input"],
    drive: ["example-drive", "temp1_input"],
  },
  limits: {
    chip: { warm: 80, hot: 95 },
    memory: { warm: 85, hot: 100 },
    drive: { warm: 65, hot: 75 },
  },
  fanLog: null,
};
