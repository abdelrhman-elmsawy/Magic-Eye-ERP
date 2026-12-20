# Codex Skills and AI Tools Inventory

**Review date:** 2026-12-20
**ERP baseline:** `main` at `5876e1324f3e6c2f3470ae54bc97b3640f216b22`

## Local Codex setup

OpenAI documents skills as folders containing `SKILL.md` frontmatter (`name`, `description`) plus workflow instructions and optional references/scripts. The documented project location is `.agents/skills/`; user-level skills are in `~/.agents/skills/`. See [OpenAI Skills](https://developers.openai.com/plugins/concepts/skills?site_locale=en), [OpenAI CLI skill installation](https://developers.openai.com/api/reference/cli), and [OpenAI’s Codex repository-workflow example](https://developers.openai.com/blog/skills-agents-sdk?site_locale=en).

The Magic Eye repository has no `AGENTS.md`, `.codex`, `.agents`, or project-local `SKILL.md` files. No ERP/accounting-specific skill was present in the surfaced Codex skills catalog. The owner can install additional skills separately; this review did not install, update, or remove any skill.

| Installed/available workflow | Purpose | Use in this review | Result |
|---|---|---|---|
| `openai-docs` | Verify current Codex/Skills documentation | Read and used to guide official-doc lookup | Confirmed `SKILL.md` folder format and supported locations |
| `codex-security:deep-security-scan` | Repeated whole-repository security scan | Invoked against the full local repository | Could not start: host requires a managed filesystem permission profile. No deep-scan result exists. |
| `codex-security:check-skills` | Read-only review of supplied skills/bundles | Read its complete workflow; no third-party skill bundle was activated | Available for a later review when a concrete local bundle is selected |
| `codex-security:threat-model` | Security threat-model workflow | Not invoked | Suitable for later accounting/API/Electron design review |
| `codex-security:security-diff-scan` | Review security-relevant code changes | Not invoked | Suitable after implementation changes |

## CyberSec AI Tools directory snapshot

The live page is client-rendered and showed a loading placeholder to the web reader. The [public source repository](https://github.com/xismail606/CyberSec-Resources) provides the current list in [`data/ai.data.js`](https://raw.githubusercontent.com/xismail606/CyberSec-Resources/main/data/ai.data.js). Its README reports **77 AI/model/coding/agent/security entries across seven categories**; the inspected data file contains those seven categories. The catalog repository is MIT licensed ([LICENSE](https://raw.githubusercontent.com/xismail606/CyberSec-Resources/main/LICENSE)). This license applies to the catalog repository, not to the third-party tools it lists.

The compact inventory below names every entry in the current upstream data snapshot. “Listed; not installed” is the baseline disposition; the source listing alone is not proof of compatibility, maintenance, safety, license terms, or availability. Entries marked “not selected” are not recommended as ERP dependencies.

| Catalog category | Entries in current upstream list | Count and disposition |
|---|---|---|
| AI Models & Chatbots | ChatGPT; DeepSeek; Claude; Gemini; Qwen; Kimi; Z.ai; Ollama | 8. ChatGPT/Codex is already the active surface. Other model services are not installed as ERP dependencies; using hosted models for source/customer data needs a privacy and data-handling decision. Ollama is a local-model option but adds operational footprint without a current product requirement. |
| AI APIs & Model Routers | OpenRouter; Google AI Studio; Groq Console; AgentRouter; OpenCode | 5. Not integrated. API keys, billing, provider retention, and external source/data transfer require a separate decision. OpenCode is also listed under coding agents. |
| AI Coding Agents & IDEs | Warp; Manus; Codex; Antigravity; OpenCode; Devin; Google Stitch; Hermes Agent; ZadLoop; DeepSeek Harness | 10. Codex is the selected local coding agent and is already active. The other entries are not installed or needed for this direct-main repository workflow. |
| Agent Skills & Frameworks | ECC; Delegate Skills; Guard Skills; Claude Skills; Spec Kit; UI UX Pro Max; OpenWolf; Impeccable; Skills.sh; SkillUI; WebGPU Claude Skill; Awesome DESIGN.md; 21st.dev; Taste-Skill; SkillSpector; TasteSkill; Agent Skills Spec; Open Design; Production Agent Skills; Ponytail; Awesome OpenClaw Skills; Awesome Claude Code; Antigravity Awesome Skills; Official Skills; Refero Styles; Websiteprompts.ai; DesignPrompts Builder; Superdesign | 28. None is installed from this directory. The Agent Skills Spec is useful as a reference. SkillSpector and Production Agent Skills are plausible optional reviews; the rest are not selected due to agent/framework mismatch, overlap, UI scope, benchmark/tutorial-only purpose, or added supply-chain/configuration surface. |
| General Coding Tools | VS Code; GitHub; Playwright CLI | 3. GitHub is the repository host; VS Code and Playwright CLI are not required for current Codex execution. Existing Electron frontend tests already provide an interaction harness. |
| AI Security & Pentesting Tools | PentesterFlow; PentesterFlow Burp Integration; OffensiveSET; OpenCrawler; Strix; Shannon; Pentest AI Agents; SecuritySkills; Prompt-Hunting; Claude BugHunter; Burp Suite MCP Server; otpkit; xss-specialist; Claude-Red; Cybersecurity Skills for Agents | 15. Not installed. Some are Claude-specific; DAST/autonomous agents can execute active probes and require an isolated authorized test target. Burp MCP requires a configured Burp instance. No tool is needed to make the current static ERP audit; CI already has CodeQL and npm audit. |
| Videos & Tutorials | Spec-Kit From A to Z; Learn Claude Code; From Recon to Report using PentesterFlow; What is OpenCode? Practical Explanation; How to Build & Use AI Agents for Real Bug Bounty Hunting - Ep. 1 (My Own Experiment); How to Build & Use AI Agents for Real Bug Bounty Hunting - Ep. 2 (Practical Lesson); Building AI Agents - Live with Ahmed Elheny; AI Agents Roadmap For Bug Hunters | 8. Learning material only; no runtime or repository integration. |
| **Total** | **77 entries** | **7 categories** |

## Candidate evaluation and recommendation

| Candidate | Source / category | Capability and installation shape | License / maintenance evidence | Magic Eye fit and privacy/security | Decision / priority |
|---|---|---|---|---|---|
| Codex | [OpenAI Codex](https://chatgpt.com/codex); coding agents | Current local Codex desktop session editing the checked-out repository | Current host-provided product; no third-party repo install | Best match for local source work. Do not feed production ERP data to external services. | Already installed/active; P0 workflow |
| OpenAI Agent Skills format | [OpenAI Skills docs](https://developers.openai.com/plugins/concepts/skills?site_locale=en) | `SKILL.md` plus optional resources; repo-local `.agents/skills/` | Official docs; no extra runtime dependency | Compatible with Codex; keep skills small, reviewed, and source-scoped. | Adopt format; P1 documentation |
| NVIDIA SkillSpector | [Official repository](https://github.com/NVIDIA/skillspector); agent skills/security | Python CLI, installed with `pipx` from the repository according to its upstream instructions | Apache-2.0 is declared upstream; active public repository snapshot | Supports Codex skill review and may help screen future third-party skill bundles. It is another executable dependency and its output still needs human review. | Optional P2 evaluation; not installed |
| Production Agent Skills | [Official repository](https://github.com/addyosmani/agent-skills); agent skills | Skill bundle/plugin marketplace integration | MIT license is shown by upstream; current public repository snapshot | Codex-compatible, but broad and duplicates local engineering conventions. Review an individual skill before use. | Not selected now; low |
| ECC | [Official repository](https://github.com/affaan-m/ECC); agent harness/skills | Large plugin/harness with scripts, hooks, MCP config, and many skill packages | MIT license declared upstream; current public repository snapshot | Has a broad host/configuration surface and overlaps Codex and this prompt. Do not install as a bundle. | Rejected as a bundled integration; high review cost |
| Guard Skills | [Official repository](https://github.com/amElnagdy/guard-skills); skills | Third-party quality-gate skills installable for Codex | Upstream repository is present; per-skill license/maintenance was not fully audited | Potential value for AI-specific tests/docs but overlaps existing npm/CI checks; install-time source review required. | Not selected pending targeted evidence |
| PortSwigger Burp Suite MCP | [Official repository](https://github.com/portswigger/mcp-server); AI security | MCP controls/queries a configured Burp Suite instance | Official PortSwigger repository; license and exact local prerequisites need review before any install | Could test a locally running app, but can send requests and exercise state-changing APIs. Use only against a disposable authorized instance with a tight scope. | Not selected for this static baseline |
| Strix / Shannon / OpenCrawler / PentesterFlow | Upstream repositories linked from CyberSec data; AI security/DAST | Autonomous or active application testing | Individual licenses and maintenance not reviewed in this pass | Active probes/exploit attempts create more risk than current passive source review and require a disposable local target. | Not installed; revisit only for an approved isolated DAST phase |
| Hosted models and routers | OpenRouter, Google AI Studio, Groq, AgentRouter, other hosted assistants | External API and account/key setup | Provider-specific terms and retention differ; not reviewed for ERP data | May transmit proprietary source or business data and incur cost. No ERP runtime need. | Not selected |
| Claude/Antigravity/OpenClaw-specific skill bundles | Claude Skills, Claude BugHunter, Claude-Red, OpenWolf, Awesome Claude Code, OpenClaw skills, Antigravity collections | Agent-specific configuration/plugins | Mixed third-party licenses and maintenance | Not directly compatible with this Codex runtime without adaptation; adaptation would add supply-chain and validation work. | Not selected |
| UI generator/style collections | UI UX Pro Max, Impeccable, Taste-Skill, TasteSkill, Refero Styles, 21st.dev, DesignPrompts Builder, Superdesign, Websiteprompts.ai, Open Design | UI reference/design or generated components | Mixed; not individually audited | Current design tokens and layout exist; generated dependencies/assets could break RTL, role masking, or licensing. | Reference-only if needed; not installed |
| General tools, directories, benchmarks, and tutorials | VS Code, GitHub, Playwright CLI, Skills.sh, Ponytail, Prompt-Hunting, videos/tutorials, design/reference lists | Editor, repo host, registry, benchmark, prompts, or learning links | Mixed or not applicable | Not production dependencies. Existing test harness and GitHub workflows are sufficient for this baseline. | Not selected |

## Project skills architecture

Do not import an entire third-party skill catalog. If repeated work proves a need, add a small reviewed project skill under `.agents/skills/` with a tested trigger and bounded responsibility:

1. `magic-eye-accounting` — account/posting invariants, rounding, reversals, and required accounting evidence.
2. `magic-eye-database-migrations` — SQLite migration, backup, legacy-data, and rollback checks.
3. `magic-eye-workflow-verification` — trace UI → API → database → stock/ledger effects and run targeted suites.
4. `magic-eye-electron-release` — preload/runtime boundaries, package contents, and Windows acceptance evidence.

These are proposals, not installed skills. Existing repository conventions, actual workflows, and verification commands should be captured before writing each skill; avoid repeating instructions that belong in a concise repository `AGENTS.md`.

## Security and privacy conclusions

- Upstream catalog metadata is untrusted discovery data. A directory listing does not prove that a package is official, maintained, licensed for the intended use, or safe to install.
- Do not upload company/customer databases, credentials, JWTs, or unreleased source to hosted models or routers without explicit data-policy approval.
- Do not run autonomous pentest tools against production or real customer databases. Use an isolated, disposable local instance and a written target scope.
- Review skill `SKILL.md`, scripts, references, requested permissions, external calls, and install lifecycle before use. Keep a pinned revision and record the validation result if a skill is adopted.
- Current verification evidence is limited to local source inspection, npm dependency audits, repository CI configuration, and the failed deep-scan startup described in `docs/ERP_TRANSFORMATION_AUDIT.md`.
