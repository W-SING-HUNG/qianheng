export interface PlanFeature {
  text: string;
  included: boolean;
}

export interface PlanDef {
  id: 'free' | 'single' | 'pro' | 'team';
  name: string;
  tagline: string;
  price: string;
  priceUnit: string;
  priceNote: string;
  earlyBird?: string;
  featured?: boolean;
  cta: string;
  ctaType: 'start' | 'waitlist-pro' | 'waitlist-team';
  features: PlanFeature[];
}

export const BETA_NOTE = '首发体验期：全部功能免费开放，无需绑定支付方式。';
export const PRICING_NOTE =
  '价格页公示正式收费方案；首发体验期内不产生任何费用，正式收费前将提前公告。';

export const PLANS: PlanDef[] = [
  {
    id: 'free',
    name: '轻体检',
    tagline: '合同基础风险筛查',
    price: '¥0',
    priceUnit: '',
    priceNote: '基础功能免费 · 正式收费后每月 1 份基础体检',
    cta: '开始免费体检',
    ctaType: 'start',
    features: [
      { text: '每月 1 份基础体检', included: true },
      { text: '安全分、风险总数与分布', included: true },
      { text: '前 2 条高风险摘要', included: true },
      { text: '缺失条款清单', included: true },
      { text: '条款快检不限次、条款库全量', included: true },
      { text: '基础版 PDF 1 次与分享卡', included: true },
      { text: '全部风险明细与修订文本', included: false },
      { text: '协商话术、修订版对比', included: false },
    ],
  },
  {
    id: 'single',
    name: '单份体检',
    tagline: '重要合同，签署前完整审查',
    price: '¥19.9',
    priceUnit: '/ 份',
    priceNote: '正式收费计划 · 体验期内免费',
    earlyBird: '首发优惠 ¥9.9（限前 1000 份）',
    cta: '免费体检合同',
    ctaType: 'start',
    features: [
      { text: '完整风险清单与逐条解读', included: true },
      { text: '条款原文、法条与施行日', included: true },
      { text: '可直接复制的修订文本', included: true },
      { text: '三种口吻 × 两种渠道协商话术', included: true },
      { text: '同合同修订版复检 1 次', included: true },
      { text: 'PDF 报告导出与脱敏分享页', included: true },
      { text: '云端保存不少于 1 年', included: true },
    ],
  },
  {
    id: 'pro',
    name: '签衡 Pro',
    tagline: '个人全年合同风险管理',
    price: '¥199',
    priceUnit: '/ 年',
    priceNote: '正式收费计划 · 体验期内免费',
    earlyBird: '首发优惠 ¥149',
    featured: true,
    cta: '登记 Pro 候补',
    ctaType: 'waitlist-pro',
    features: [
      { text: '每月 5 份体检 · 全年 60 份', included: true },
      { text: '全部单份体检权益', included: true },
      { text: '修订版对比与复检不限次', included: true },
      { text: '新合同类型与规则优先体验', included: true },
      { text: '反馈优先响应', included: true },
      { text: '按年续费，到期前提醒', included: true },
    ],
  },
  {
    id: 'team',
    name: '团队版',
    tagline: '面向园区、工会、律所与创业团队',
    price: '¥499',
    priceUnit: '/ 年',
    priceNote: '正式收费计划 · 5 席位 · 开放候补登记',
    cta: '预约团队版候补',
    ctaType: 'waitlist-team',
    features: [
      { text: '5 个席位 · 每席位每月 5 份', included: true },
      { text: '超出部分按 ¥15/份计', included: true },
      { text: '统一开票', included: true },
      { text: '团队合同档案与批量导出', included: true },
      { text: '品牌报告与 API 接入（规划中）', included: true },
      { text: '首版开放候补登记', included: true },
    ],
  },
];

export const PRICING_FAQ: Array<{ q: string; a: string }> = [
  {
    q: '为什么当前全部功能免费？',
    a: '签衡处于首发体验期，全部功能免费开放。体验期内无需绑定支付方式；正式收费前，签衡将提前公告收费时间与方案。',
  },
  {
    q: '正式收费后如何计费？',
    a: '正式方案为：轻体检免费、单份体检 ¥19.9/份、Pro ¥199/年、团队版 ¥499/年（5 席位）。单份按份购买；Pro 按年续费，到期前提醒。',
  },
  {
    q: '一份合同体检需要多久？',
    a: '粘贴或上传合同后，规则引擎通常在 1 秒内完成条款切分、风险识别与评分；加上阅读报告与协商准备，多数合同可在 5–10 分钟内处理完成。',
  },
  {
    q: '合同如何保存与使用？',
    a: '合同仅保存在您的账户中，用于生成和回看报告；不用于模型训练，不向其他用户展示。您可随时删除单份合同、导出全部数据或注销账户。分享页默认关闭，开启后仅展示评分与脱敏后的风险摘要。',
  },
  {
    q: '签衡与律师审查如何配合？',
    a: '签衡提供标准化、可追溯的合同风险识别与修订建议，适用于签约前快速自查与协商准备。涉及重大金额、人身权益、复杂交易或已发生争议时，建议同时咨询执业律师或当地法律援助机构（12348）；签衡报告可作为与律师沟通的基础材料。',
  },
  {
    q: '支持哪些合同类型和文件格式？',
    a: '目前支持房屋租赁合同、劳动合同、自由职业/服务外包合同、培训/健身预付式合同，以及通用合同的基础格式条款检查。文件支持 PDF（文字版）、DOCX、TXT、Markdown，也可直接粘贴文本；扫描件 PDF 暂不支持，请复制文字后粘贴。',
  },
  {
    q: '条款库和规则如何更新？',
    a: '当前规则版本为 2026.12，已纳入 2025–2026 年施行的《住房租赁条例》、劳动争议司法解释（二）、预付式消费司法解释、修订后的《仲裁法》等法规。重要法律变化后，签衡将同步更新规则并在产品内标注版本。',
  },
];
