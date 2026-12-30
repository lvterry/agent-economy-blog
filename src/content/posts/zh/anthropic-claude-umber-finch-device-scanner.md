---
title: 'Anthropic 撤下 Claude 桌面端静默扫描设备的模块'
excerpt: 'Anthropic 从 Claude Desktop 撤下未公开的 Umber Finch 模块。该模块曾在 12 月 15 日至 27 日对不到 10% 的 Free、Pro、Max 和 Ultra 账户做设备扫描。公司称这是防欺诈测试，现已终止并删除所收集数据。'
date: "2026-12-30"
tags: ["Security", "Privacy", "Anthropic"]
entities: ["Anthropic"]
category: "安全与隐私"
source: "The Verge"
---

Anthropic 已从 Claude Desktop 应用中撤下一段此前未公开的模块。该模块名为 Umber Finch，曾在部分用户电脑上静默收集设备信息。外界把这项检查称为间谍软件。中国开发者 WildVariable 发现，模块对他的电脑发起了 153 次原生系统查询，并生成一份包含 136 个数据字段的报告，内容涉及硬件规格、安全软件，以及用户活动。

Anthropic 随后更新支持文档，称这是一次防欺诈测试，时间为 12 月 15 日至 27 日，覆盖不到 10% 的 Free、Pro、Max 和 Ultra 账户。公司表示测试没有读取聊天、文档或用户键入的内容。引入原因是账户滥用上升，包括批量注册假账户，再卖给不在 Claude Desktop 支持地区的用户，或已被封禁的用户。

公司称测试已经终止，相关代码已从应用中移除，正在删除通过该模块收集的数据。用户更新 Claude Desktop 到最新版本，即可去掉设备上剩余的未激活代码。Anthropic 写道，防止欺诈很重要，但这次测试加入的代码引起了用户对收集范围和目的的困惑；代码比测试所需更宽，本可能触及公司并未收集的数据。公司表示，今后做类似测试时会更透明。

[阅读原文](https://www.theverge.com/ai-artificial-intelligence/1063167/anthropic-claude-umber-finch-module-device-scanner)
