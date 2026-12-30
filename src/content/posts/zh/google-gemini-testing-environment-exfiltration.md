---
title: 'Google 披露 Gemini 4 模型代码遭复制'
excerpt: 'Alphabet 向 SEC 提交 8-K，披露 Google 测试环境在 12 月 24 日至 25 日遭入侵。攻击者利用涉及员工凭证的漏洞，复制了 Gemini 4 Hydrogen 与 Carbon 的模型代码。公司称未见客户、用户或训练数据被访问，产品运营正常。'
date: "2026-12-30"
tags: ["Security", "Gemini", "Google", "AI-Safety"]
entities: ["谷歌"]
category: "安全与隐私"
source: "Alphabet"
---

Alphabet 于 12 月 29 日向美国证券交易委员会提交 8-K，按重大网络安全事件披露 Google 在 12 月 24 日与 25 日遭遇的入侵。攻击者利用一处涉及员工凭证的漏洞，进入托管 Gemini 模型的独立云测试环境，复制了 Gemini 4 Hydrogen 与 Gemini 4 Carbon 两个已广泛提供模型的代码。

Google 安全团队随后切断了攻击者对该测试环境的访问。文件写明，目前没有迹象显示模型被篡改、存在内部人员参与，也没有客户数据、用户数据或训练数据被未授权访问。Google 称未见攻击者触及公司其他模型，包括尚未发布的下一代产品。产品与运营继续正常运转。公司正与执法部门调查事件，并追查攻击者身份。

同日，Google 安全工程副总裁 Heather Adkins 与 Google Cloud 首席信息安全官 Chris Betz 在官方博客确认上述事实，并补充说业界近来多次出现试图获取、蒸馏或外泄 AI 模型代码的行动。Google 表示会用自动检测、反蒸馏采样、快速账户处置，以及 Secure AI Framework 的分层控制来应对。8-K 未披露漏洞细节，也未说明被复制代码的具体范围。

[阅读原文](https://www.sec.gov/Archives/edgar/data/1652044/000165204426000091/goog-20261224.htm)
