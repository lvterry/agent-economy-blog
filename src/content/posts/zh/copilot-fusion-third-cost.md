---
title: "Copilot Fusion 用三分之一成本拿下编程智能体第一"
excerpt: "GitHub 的 Copilot Fusion Max 在 Artificial Analysis 编程智能体指数上排第一，每个任务 4.13 美元，约为 Claude Code 搭配 Opus 5.5 的三分之一。它的本事不在模型，而在每一轮重新选工作流。"
date: "2026-12-09"
tags: ["AI-Coding", "Coding", "Agentic AI"]
entities: ["GitHub", "Anthropic", "OpenAI", "谷歌"]
category: "AI 应用"
source: "GitHub Blog"
---

一个小时的编程任务可能包含几百次模型调用。读文件、跑测试、修 import 大多例行，真正决定成败的只有几步。全交给最强模型是浪费，全交给便宜模型又会砸在难的那几步上。GitHub 12 月 7 日宣布 Copilot Fusion 全面可用，做的就是这道分辨题。

在 Artificial Analysis 的编程智能体指数 v2.1 上，Copilot Fusion Max 以 60 分在 17 个智能体中排第一，每个任务 4.13 美元；Claude Code 配 Opus 5.5（max）要 12.61 美元。Terminal-Bench 4.1 上它解出 71.2%，比 Opus 5.5 和 Fable 5.2 高 5.4 个百分点，整轮评测花掉 2,000 美元，两位对手分别是 4,700 和 16,500 美元。

做法是按轮出计划，不是按提示选模型。计划分三种：单一模型直接做完；便宜模型先写，一个只读裁判打 1 到 5 分，够 3 分就收；或者一个模型起草、最多三个别家模型挑错、原模型再改。配上模型和推理档位，组合有数万种，三个 effort 级别把它们裁到可用的范围。

真正的难点是缓存。换模型等于把整段对话历史按新价重算。Fusion 让一个根模型持有主上下文，裁判和批评者只读不接管；下一轮优先沿用当前根模型，只在任务性质变了、切换又划算时才换。根模型切换率因此从 52% 降到 37%，缓存命中率 95%，与榜单前五最好的水平持平。

他们还摸到了边界：任务长、结果可验证时，多模型工作流全面胜出；多轮对话里，没有任何工作流打赢最好的单模型。所以大多数轮次仍走单一模型，cascade 和 critique 只留给检查真能改变结果的工作。

Fusion 已向所有 Copilot 套餐开放，按各模型标准价计费，12 月 31 日前付费套餐的模型费用打七折。

[阅读原文](https://blog.github.com/ai-and-ml/copilot-fusion-1-among-coding-agents-at-one-third-the-cost/)
