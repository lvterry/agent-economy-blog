---
title: "Theta 把模型权重视为一种新的数据模态"
excerpt: "Weight Space Labs 发布 30 亿参数的 Theta，在 5 万个开源模型的权重上做预训练。它把任意网络压进一个光滑的潜空间，再解码回可运行的权重，重构、调优和训练都在这层空间里完成。"
date: "2026-12-10"
tags: ["Foundation Model", "AI-Model", "Open-Source", "Weight-Space"]
entities: ["Weight Space Labs", "Hugging Face"]
category: "AI 模型"
source: "Weight Space Labs"
---

Weight Space Labs 12 月 8 日发布 Theta，一个 30 亿参数的基础模型。它的预训练语料是模型权重：从 Hugging Face 上 320 万个公开模型里筛出 5 万个，合计约 1700 亿个「权重 token」。

做法是把权重视为一种数据模态。每个神经元的输入权重被切成 256 个一组作为一个 token，编码器压成 128 维潜变量，解码器再还原成能跑的权重，压缩比两倍。配上把张量名和形状编码进来的位置嵌入，几千种命名习惯下的层都能被认出是哪一种。

这层潜空间光滑且可微，单张 GPU 上几秒就能用梯度推动一个网络。ImageNet ResNet-50 压成一半大小后解码，top-1 准确率 60.4%，在潜空间里再优化 10 步升到 67.4%，原始模型是 76.3%。更值得看的是训练：同一个 CIFAR-10 小 CNN，在潜空间上跑 Adam 达到 66% 只要 2,822 步，直接训练权重需要 7,934 步。作为对照，让一个大模型逐个写出这些权重，花掉约 3.85 万个生成 token，最终停在 31.8%。

Theta 没有被训练去做这些事，它只学会了重构权重，其余能力是顺带长出来的。这条路和 GPT-1 当年只学会预测下一个 token 有几分相似：先有一个能压缩、能还原的通用表征，再谈生成和编辑。三档模型已在 Hugging Face 开放，代码示例在 GitHub。

[阅读原文](https://weightspacelabs.ai/theta/)
