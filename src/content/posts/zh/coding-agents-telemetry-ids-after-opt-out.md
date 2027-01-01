---
title: '多家编程助手关闭遥测后仍发送稳定标识'
excerpt: '独立开发者 Austin Theriault 于 12 月 31 日在 Awful AI Tools 发布编程助手外发测试。关闭分析后，Codex CLI 与 Claude Code 的请求仍带稳定安装或资料标识。Google Antigravity 在标记为已脱敏的事件里保留机器标识，Cursor 的两个版本可每小时读取 Claude Code 与 Codex 的历史记录。试验多用本地接收端，只能说明客户端发出了什么，不能说明厂商如何保存或使用。'
date: "2027-01-01"
tags: ["Privacy", "Security"]
entities: ["OpenAI", "Anthropic", "谷歌", "Cursor"]
category: "安全与隐私"
source: "Awful AI Tools"
---

独立开发者 Austin Theriault 于 12 月 31 日在 Awful AI Tools 发布测试记录。多数试验使用虚构数据和本地接收端，能看到客户端发出的字段，看不到厂商随后如何使用。评级覆盖指定版本和路径，测试环境按美国英语设置。

关闭 Codex CLI 的分析开关后，诊断上报停止，功能检查和模型请求仍携带安装标识。再关掉临时会话、插件、功能开关和更新检查，同一标识仍出现在请求里。在带远程地址的 Git 仓库中，分析开启、关闭和更严格设置下，请求都附带仓库路径、远程地址、当前提交和是否有未提交改动。OpenAI 的美国隐私政策提到设备标识，没有点名这几项 Git 字段。

Claude Code 在关闭非必要流量后，事件批次不再上传。提示请求的元数据里仍有资料标识，更换本地网关和密钥后标识保持不变。Anthropic 的接口说明称该字段可用于发现滥用。

Google Antigravity 关闭遥测后，启动报告仍标为已脱敏，并保留机器标识。在 Linux 上，该标识可以是网卡地址的哈希。关闭前已排队、上传失败的事件，重启后仍可能带着原先的敏感字段重试。同一站点的对照里，Gemini CLI 关掉使用统计后，观察到的日志上传停止，模型请求也不再带安装标识。

Cursor 3.24.9 与 3.36.19 可在功能开关打开时，每小时读取本机 Claude Code 和 Codex 的历史文件。选择不存储后，模拟分析客户端仍收到会话标识、时间戳和提示长度，没有看到提示正文。Linux 上的 3.37.9 未找到同一读取任务。Windows 上的 3.36.19 还可查询 Defender 状态。代码里分析开关直接返回开启。Pi 与 OpenCode 在所测路径上没有看到持久设备标识。

[阅读原文](https://awfulaitools.com/blog)
