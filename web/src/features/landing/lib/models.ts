/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import {
  Bolt,
  Box,
  Brain,
  Cloud,
  Cpu,
  Eye,
  Globe,
  Grid2x2,
  Play,
  Sparkles,
  Sun,
  TrendingUp,
  Video,
  type LucideIcon,
} from 'lucide-react'

export interface ModelEntry {
  name: string
  tag: string
  desc: string
  icon: LucideIcon
}

/**
 * Showcase copy for the landing page. These are marketing entries,
 * deliberately independent of the channels configured in admin — editing the
 * list is a code change. Names track the current flagship generation from
 * major vendors; refresh periodically.
 */
export const domesticModels: readonly ModelEntry[] = [
  {
    name: 'GPT-5.5 Pro',
    tag: '全能旗舰',
    desc: '编程与智能体任务全面领先，复杂工作流首选',
    icon: Bolt,
  },
  {
    name: 'Claude Opus 5.5',
    tag: '深度推理',
    desc: '智能指数榜首，长链路 Agent 编排行业标杆',
    icon: Brain,
  },
  {
    name: 'Gemini 3.1 Pro',
    tag: '原生多模态',
    desc: '百万级上下文，图文音视频统一理解生成',
    icon: Globe,
  },
  {
    name: 'DeepSeek V4',
    tag: '极致性价比',
    desc: '开源生态标杆，数学与代码推理比肩国际',
    icon: Cpu,
  },
  {
    name: '智谱 GLM-5.3',
    tag: '国产领跑',
    desc: '全栈自主可控，复杂推理与工具调用兼备',
    icon: Sparkles,
  },
  {
    name: 'Kimi K3',
    tag: '超长文本',
    desc: '深度打磨长上下文理解与多轮复杂任务',
    icon: Box,
  },
]

export const imageModels: readonly ModelEntry[] = [
  {
    name: 'Nano Banana Pro',
    tag: '编辑王者',
    desc: '精准文字渲染与多参考图编辑的全能选手',
    icon: Sun,
  },
  {
    name: 'GPT Image 2.6',
    tag: '语义理解',
    desc: '完美遵循复杂提示词，版式与图文编排出色',
    icon: Box,
  },
  {
    name: 'Seedream 5.5',
    tag: '国产新锐',
    desc: '多参考产品图与中文语义生成表现亮眼',
    icon: Sparkles,
  },
  {
    name: 'FLUX.2',
    tag: '开源生态',
    desc: '开源权重灵活部署，高质量写实与精细控制',
    icon: Grid2x2,
  },
  {
    name: 'Midjourney V7',
    tag: '艺术美学',
    desc: '业界领先的艺术风格与氛围感图像生成',
    icon: Eye,
  },
  {
    name: 'Qwen Image 3.0',
    tag: '中文写实',
    desc: '中文文字渲染与写实人像分层编辑出色',
    icon: Cpu,
  },
]

export const videoModels: readonly ModelEntry[] = [
  {
    name: 'Sora 2',
    tag: '物理真实',
    desc: '长镜头与物理一致性，影视级画面质感',
    icon: Play,
  },
  {
    name: 'Veo 3.1',
    tag: '原生音效',
    desc: '电影级质感，画面与音效一次同步生成',
    icon: Video,
  },
  {
    name: '可灵 Kling 4.0',
    tag: '运镜大师',
    desc: '图生视频与精细运镜控制行业领先',
    icon: TrendingUp,
  },
  {
    name: 'Seedance 2.5',
    tag: '极速生成',
    desc: '物理基准测试领先，电影感运镜表现出色',
    icon: Bolt,
  },
  {
    name: '海螺 MiniMax H3',
    tag: '高性价比',
    desc: '写实动作与多语言指令理解表现亮眼',
    icon: Cloud,
  },
  {
    name: '通义万相 Wan 3.0',
    tag: '开源全能',
    desc: '1080P 高清生成，开源生态持续演进',
    icon: Globe,
  },
]
