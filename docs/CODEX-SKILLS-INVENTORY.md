# Codex Skills and AI Tools Inventory

**Review date:** 2026-12-20
**Initial ERP baseline:** `5876e1324f3e6c2f3470ae54bc97b3640f216b22` on `main`
**Current verified commits:** audit/release `9515886`, dependency fix `0e3baa1`, project skills `d223b74`

## Local Codex setup

OpenAI documents skills as folders containing `SKILL.md` frontmatter (`name`, `description`) plus workflow instructions and optional references/scripts. The documented project location is `.agents/skills/`; user-level skills are in `~/.agents/skills/`. See [OpenAI Skills](https://developers.openai.com/plugins/concepts/skills?site_locale=en), [OpenAI CLI skill installation](https://developers.openai.com/api/reference/cli), and [OpenAI’s Codex repository-workflow example](https://developers.openai.com/blog/skills-agents-sdk?site_locale=en).

The repository initially had no `AGENTS.md` or project-local `.agents/skills/`; this work added concise repository guidance and ten Magic Eye-specific skills. They use Codex's documented folder and `SKILL.md` frontmatter format, contain no scripts or dependencies, and are distinct from the surfaced user-installed skills. No third-party skill or tool was installed, updated, or removed.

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

### Per-entry disposition

The following classification applies to each listed entry. “Not selected” means it is not a dependency or agent integration for this repository; it does not assert that the upstream project is unsafe. Detailed license/maintenance checks are recorded only for the shortlisted candidates below.

| Entry | Classification | Reason |
|---|---|---|
| ChatGPT | Already available; no ERP integration | Active assistant surface; do not connect ERP data to an additional service. |
| DeepSeek | Available; not installed | Hosted model; source/data handling and cost need provider review. |
| Claude | Available; not installed | Hosted model; source/data handling and cost need provider review. |
| Gemini | Available; not installed | Hosted model; source/data handling and cost need provider review. |
| Qwen | Available; not installed | Hosted/local model choice adds no current project capability. |
| Kimi | Available; not installed | Hosted model; source/data handling and cost need provider review. |
| Z.ai | Available; not installed | Hosted model; source/data handling and cost need provider review. |
| Ollama | Available; not installed | Local serving is possible, but adds a model runtime without a product requirement. |
| OpenRouter | Available; not integrated | Router requires provider keys, billing, and an external-data policy. |
| Google AI Studio | Available; not integrated | API use requires provider and source-data review. |
| Groq Console | Available; not integrated | Hosted API adds keys, billing, and external-data handling. |
| AgentRouter | Available; not integrated | Router's provider, retention, and key controls need review. |
| OpenCode (API/router category) | Duplicate listing; not installed | Also listed as a coding agent; Codex is the active local workflow. |
| Warp | Available; not installed | Terminal product adds no capability needed by Codex's repository workflow. |
| Manus | Available; not installed | Hosted autonomous agent would add external data and action risk. |
| Codex | Already installed and active | Current local repository agent; preferred for this task. |
| Antigravity | Available; not installed | Separate agent/IDE configuration is unnecessary for this local workflow. |
| OpenCode (coding category) | Available; not installed | Duplicate with the router row; no replacement for active Codex workflow. |
| Devin | Available; not installed | Hosted coding agent needs external repository/data review. |
| Google Stitch | Available; not installed | UI generation is not required for the current ERP implementation. |
| Hermes Agent | Available; not installed | Additional autonomous agent runtime and permissions are not justified. |
| ZadLoop | Available; not installed | Agent integration and data boundaries were not verified for this project. |
| DeepSeek Harness | Available; not installed | Agent harness adds external model and execution configuration without need. |
| ECC | Available; not installed | Broad hooks/MCP/skills surface overlaps Codex; review individual pieces first. |
| Delegate Skills | Available; not installed | Individual source, license, maintenance, and scope were not reviewed. |
| Guard Skills | Available; not installed | Potential candidate, but individual skill and install behavior need review. |
| Claude Skills | Not selected | Claude-specific configuration does not load as a Codex skill unchanged. |
| Spec Kit | Available; not installed | Adds a separate spec workflow that is not required by the current project. |
| UI UX Pro Max | Available; not installed | Design skill adds no current need and must preserve project branding/RTL. |
| OpenWolf | Available; not installed | Agent fit and install behavior were not verified. |
| Impeccable | Available; not installed | UI/style guidance is not needed as a separate dependency. |
| Skills.sh | Reference only | Skill registry/discovery service, not a Magic Eye runtime dependency. |
| SkillUI | Reference only | Skill browsing UI does not provide a needed project workflow. |
| WebGPU Claude Skill | Not selected | Claude-specific and unrelated to current ERP requirements. |
| Awesome DESIGN.md | Reference only | Design-document examples; no runtime integration. |
| 21st.dev | Available; not installed | Component source/licensing and RTL compatibility need per-component review. |
| Taste-Skill | Available; not installed | Style direction could conflict with existing Magic Eye branding. |
| SkillSpector | Available; optional review candidate | Codex-compatible security review may help later; executable was not installed or run. |
| TasteSkill | Available; not installed | Styling workflow adds no current need; source not adopted. |
| Agent Skills Spec | Reference only | Format reference; project uses the official Codex skill format. |
| Open Design | Reference only | Design inspiration only; no code or asset imported. |
| Production Agent Skills | Available; not installed | Broad bundle; review an individual skill before adopting it. |
| Ponytail | Available; not installed | Framework fit and install behavior were not verified. |
| Awesome OpenClaw Skills | Not selected | OpenClaw-specific collection is not directly loaded by Codex. |
| Awesome Claude Code | Not selected | Claude Code-specific collection is not directly loaded by Codex. |
| Antigravity Awesome Skills | Not selected | Antigravity-specific collection is not directly loaded by Codex. |
| Official Skills | Reference only | Catalog reference; no additional skill was required for this workflow. |
| Refero Styles | Reference only | UI reference material only; no asset imported. |
| Websiteprompts.ai | Reference only | Prompt library, not an ERP runtime integration. |
| DesignPrompts Builder | Reference only | Prompt/design tool; no current implementation need. |
| Superdesign | Available; not installed | Adds a design-generation workflow without a current product requirement. |
| VS Code | Available; not required | Codex desktop is the current editor surface. |
| GitHub | Already in use | Repository host and Git remote are active; no extra agent integration. |
| Playwright CLI | Available; not installed | Existing Electron frontend harness covers current UI interaction checks. |
| PentesterFlow | Available; not installed | Active DAST needs a disposable local target and explicit scope. |
| PentesterFlow Burp Integration | Available; not installed | Requires Burp configuration and active testing of a disposable target. |
| OffensiveSET | Available; not installed | Security automation is outside the current passive source-review scope. |
| OpenCrawler | Available; not installed | Active crawling requires an isolated, explicitly scoped application. |
| Strix | Available; not installed | Autonomous DAST needs isolated targets and per-tool audit. |
| Shannon | Available; not installed | Autonomous testing needs isolated targets and per-tool audit. |
| Pentest AI Agents | Available; not installed | Active agent testing is not required for this baseline. |
| SecuritySkills | Available; not installed | Third-party skills need a source/permissions review before use. |
| Prompt-Hunting | Reference only | Prompt collection, not a runtime security integration. |
| Claude BugHunter | Not selected | Claude-specific workflow and install surface are not used by Codex. |
| Burp Suite MCP Server | Available; not installed | Requires a configured Burp instance and a disposable authorized target. |
| otpkit | Available; not installed | OTP utility is unrelated to ERP coding and current security checks. |
| xss-specialist | Not selected | Agent-specific/active XSS workflow requires compatibility and target review. |
| Claude-Red | Not selected | Claude-specific security configuration is not directly compatible with Codex. |
| Cybersecurity Skills for Agents | Available; not installed | Third-party bundle needs per-skill source, license, and permission review. |
| Spec-Kit From A to Z | Reference only | Tutorial content; no runtime integration. |
| Learn Claude Code | Reference only | Agent-specific learning material; no runtime integration. |
| From Recon to Report using PentesterFlow | Reference only | Tutorial content; no runtime integration. |
| What is OpenCode? Practical Explanation | Reference only | Tutorial content; no runtime integration. |
| How to Build & Use AI Agents for Real Bug Bounty Hunting - Ep. 1 (My Own Experiment) | Reference only | Tutorial content; no runtime integration. |
| How to Build & Use AI Agents for Real Bug Bounty Hunting - Ep. 2 (Practical Lesson) | Reference only | Tutorial content; no runtime integration. |
| Building AI Agents - Live with Ahmed Elheny | Reference only | Learning material only. |
| AI Agents Roadmap For Bug Hunters | Reference only | Learning material only. |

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

Ten bounded project skills were added under `.agents/skills/`. Each has Codex frontmatter and an actionable workflow tied to real files and checks in this repository:

| Project skill | Responsibility |
|---|---|
| `magic-eye-architecture` | Trace the current full-stack architecture and preserve reusable patterns. |
| `magic-eye-accounting` | Require balanced, auditable entries, policy clarity, and reconciliations. |
| `magic-eye-database` | Review additive SQLite migrations, legacy data, transactions, and rollback. |
| `magic-eye-backend` | Check Express validation, server authorization, branch isolation, and projections. |
| `magic-eye-frontend` | Check React behavior, bilingual RTL/LTR, accessibility, and print/export. |
| `magic-eye-electron-security` | Review preload/IPC boundaries and packaged Windows contents. |
| `magic-eye-security-audit` | Verify source-backed security findings and fixes without unsafe scans. |
| `magic-eye-testing` | Select workflow tests and record exact regression evidence. |
| `magic-eye-code-review` | Review the complete diff, data effects, regression coverage, and staged changes. |
| `magic-eye-release` | Verify main-only commits, tests, Windows artifacts, and package contents. |

The files were checked for matching names, required frontmatter, non-empty triggers, and workflow content. Automatic discovery was not independently observed in this running Codex session, so this review does not claim that the host loaded them. They have no executable scripts or third-party dependencies. They supplement `AGENTS.md`; they do not override repository rules or grant permission to access production data.

## Security and privacy conclusions

- Upstream catalog metadata is untrusted discovery data. A directory listing does not prove that a package is official, maintained, licensed for the intended use, or safe to install.
- Do not upload company/customer databases, credentials, JWTs, or unreleased source to hosted models or routers without explicit data-policy approval.
- Do not run autonomous pentest tools against production or real customer databases. Use an isolated, disposable local instance and a written target scope.
- Review skill `SKILL.md`, scripts, references, requested permissions, external calls, and install lifecycle before use. Keep a pinned revision and record the validation result if a skill is adopted.
- No external agent was installed or given project data. Current verification evidence includes local source review, npm audits, backend/frontend tests, production and Windows package builds, archive checks, and the blocked deep-scan startup described in `docs/ERP_TRANSFORMATION_AUDIT.md`.
