export type ProductStatus = "live" | "building" | "planned";

export interface ProductLine {
  /** 产品标识。 */
  id: string;
  /** 对外产品名。 */
  name: string;
  /** 中文副名，跟着品牌名走一行小字。 */
  hanzi: string;
  /** 一句话说明产品用途。 */
  tagline: string;
  /** 英文一句话说明。 */
  taglineEn: string;
  status: ProductStatus;
  href: string;
}

export const allProducts: ProductLine[] = [
  {
    id: "hub",
    name: "ZMZAI",
    hanzi: "门户",
    tagline: "浏览产品目录和工作区",
    taglineEn: "Browse the ZMZAI product catalog and workspace",
    status: "live",
    href: "https://zmzai.cloud",
  },
  {
    id: "workos",
    name: "WorkOS",
    hanzi: "工作空间",
    tagline: "对话、研究、执行任务和整理笔记",
    taglineEn: "Chat, research, run tasks, and organize notes",
    status: "live",
    href: "https://workos.zmzai.cloud",
  },
  {
    id: "code",
    name: "ZMZAI Code",
    hanzi: "编程",
    tagline: "在本地项目中修改代码、运行测试",
    taglineEn: "Edit local repositories, inspect diffs, and run tests",
    status: "live",
    href: "https://code.zmzai.cloud",
  },
  {
    id: "relay",
    name: "Relay",
    hanzi: "模型网关",
    tagline: "调用模型、管理密钥和用量",
    taglineEn: "OpenAI-compatible model gateway, API keys, and usage",
    status: "live",
    href: "https://relay.zmzai.cloud",
  },
  {
    id: "sandbox",
    name: "Sandbox",
    hanzi: "代码沙箱",
    tagline: "在隔离环境中运行代码",
    taglineEn: "Run code in an isolated execution environment",
    status: "live",
    href: "https://sandbox.zmzai.cloud",
  },
  {
    id: "memory",
    name: "Memory",
    hanzi: "长期记忆",
    tagline: "管理偏好、经验和项目上下文",
    taglineEn: "Manage scoped preferences, experience, and project context",
    status: "live",
    href: "https://memory.zmzai.cloud",
  },
];

export function statusLabel(status: ProductStatus): string {
  switch (status) {
    case "live":
      return "LIVE";
    case "building":
      return "BUILDING";
    case "planned":
      return "PLANNED";
  }
}
