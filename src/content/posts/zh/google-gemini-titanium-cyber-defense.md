---
title: 'Google 发布网络安全前沿模型 Gemini Titanium'
excerpt: 'Google 推出专为网络防御设计的 Gemini Titanium，在漏洞发现、渗透测试与补丁生成上达到前沿水平，仅通过更严格的 Fairwind Beacon 层级向受信伙伴开放。'
date: "2026-12-17"
tags: ["Gemini", "Security", "AI-Safety"]
entities: ["谷歌"]
category: "安全与隐私"
source: "Google"
---

Google 发布 Gemini Titanium，一款专为网络防御打造的前沿模型，覆盖漏洞发现、利用验证、渗透测试、补丁生成、逆向工程、安全运营与 AI 红队。它不对公众开放，而是放在 Fairwind 计划下新增的 Beacon 层级，面向关键基础设施运营方、盟国政府与经额外审查的红队、安全研究机构。

Chrome 安全团队用 CodeMender 在 Chromium 上测试，Titanium 发现的已验证漏洞是同级竞品的 5 倍，并挖出约 140 个此前未知的漏洞，补丁质量在逾 97% 的案例中优于其他领先模型。Wiz 将其接入 Red Agent：一次运行 15 分钟就打通未认证云访问，而此前 370 多个智能体小时一无所获。Mandiant 在隔离测试网里，它两小时内走完全部已知提权路径。五组外部研究员拿到 48 小时早期访问，用它在关键系统上报了逾 100 个零日。

定价为每百万输入 token 6 美元、输出 30 美元。Beacon 伙伴现已可通过 API 使用，并将陆续接入 CodeMender；Wiz 也会用它扩展 Red Agent。

[阅读原文](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-titanium-frontier-cyber-defense/)
