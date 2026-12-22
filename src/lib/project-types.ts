import type { Task } from "../data";

export type ProjectType = "website" | "web-system" | "app" | "game";
/** Owners can start a missing canvas without writing to the project on page load. */
export const canOpenPlanning = (project: { planning?: unknown } | undefined, isOwner: boolean) =>
  !!project && (isOwner || !!project.planning);
export const hasProjectFlow = (type?: string) => type === "web-system";
export const PROJECT_TYPES = [
  {
    value: "website",
    title: "Website",
    description: "Pages people visit, like a landing page or portfolio.",
  },
  {
    value: "web-system",
    title: "Web system",
    description: "Logins, data and dashboards, like Devug.",
  },
  { value: "app", title: "App", description: "Mobile or desktop app with screens." },
  { value: "game", title: "Game", description: "Levels, scenes and game logic." },
] as const;
export const flowTabs = (type: ProjectType) =>
  ({
    website: ["Pages", "Live site"],
    "web-system": ["User flow", "Pages", "Database", "Architecture", "Live site"],
    app: ["Screen flow", "Database", "Live build"],
    game: ["Game flow", "Scenes"],
  })[type];
export const effectiveProjectType = (type?: string): ProjectType =>
  PROJECT_TYPES.some((item) => item.value === type) ? (type as ProjectType) : "web-system";
/** Settings must distinguish an unclassified legacy project from a saved Web system. */
export const projectTypeSetting = (type?: string): ProjectType | "" =>
  PROJECT_TYPES.some((item) => item.value === type) ? (type as ProjectType) : "";
const STARTERS: Record<ProjectType, string[]> = {
  website: [
    "Set up the website and page routes",
    "Connect forms and content services",
    "Polish responsive layouts and accessibility",
    "Test links, performance and security headers",
    "Launch the production website",
  ],
  "web-system": [
    "Set up the application and routes",
    "Build authentication, database and access policies",
    "Polish dashboard UI and empty states",
    "Test permissions, forms and critical user flows",
    "Launch the production system",
  ],
  app: [
    "Set up the app and screen navigation",
    "Connect authentication, backend and offline data",
    "Polish screens, accessibility and loading states",
    "Test device behavior, permissions and data security",
    "Prepare a release build and launch",
  ],
  game: [
    "Set up the game and main scenes",
    "Build game state, save data and server logic",
    "Polish gameplay UI, feedback and controls",
    "Test gameplay, exploits and performance",
    "Publish and verify the live game",
  ],
};
export function starterTasks(
  type: ProjectType,
  project: string,
  prefix: string,
  actor: string,
): Task[] {
  return STARTERS[type].map((title, index) => ({
    id: `${prefix}-${index + 1}`,
    project,
    title,
    reporter: actor,
    type: index === 3 ? "Improvement" : "Feature",
    priority: "Medium",
    status: "To Do",
    due: "",
    description: `## Acceptance criteria\n- [ ] ${title}\n- [ ] Verify the result and record any follow-up work.`,
    commits: [],
    comments: [],
    activity: [
      { id: crypto.randomUUID(), who: actor, text: "created this starter task", when: "just now" },
    ],
  }));
}
export function starterMermaid(type: ProjectType, scenes = false) {
  if (scenes)
    return "flowchart LR\n  Menu[Main menu] --> Lobby[Lobby]\n  Lobby --> Level[Game scene]\n  Level --> Results[Results]\n  Results --> Lobby\n";
  return {
    website:
      "flowchart LR\n  Home[Home] --> Work[Work]\n  Home --> About[About]\n  Work --> Contact[Contact]\n",
    "web-system":
      "flowchart LR\n  Visit[Visit site] --> SignIn[Sign in]\n  SignIn --> Dashboard[Dashboard]\n  Dashboard --> Project[Open project]\n  Project --> Task[Create or update task]\n",
    app: "flowchart LR\n  Launch[Launch app] --> Onboard[Onboarding]\n  Onboard --> Home[Home screen]\n  Home --> Detail[Detail screen]\n  Detail --> Home\n",
    game: "flowchart LR\n  Start[Start game] --> Lobby[Lobby]\n  Lobby --> Play[Core gameplay]\n  Play --> Reward[Rewards]\n  Reward --> Save[Save progress]\n  Save --> Lobby\n",
  }[type];
}
