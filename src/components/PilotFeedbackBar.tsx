import { useState } from 'react';
import { Button, Input, Modal, Rate, Select, notification } from 'antd';
import {
  submitPilotFeedback,
  type PilotFeedbackCategory,
} from '../api/pilotFeedback';

const FEEDBACK_CATEGORY_OPTIONS: { value: PilotFeedbackCategory; label: string }[] = [
  { value: 'useful', label: '有用 / 准确' },
  { value: 'useless', label: '不好用 / 答非所问' },
  { value: 'missing_feature', label: '缺少功能 / 提需求' },
  { value: 'ux_issue', label: '交互体验问题' },
  { value: 'bug', label: '系统异常 / Bug' },
];

interface PilotFeedbackBarProps {
  sessionId?: string | null;
  runId?: string | null;
  messageId?: string | null;
}

export function PilotFeedbackBar({ sessionId, runId, messageId }: PilotFeedbackBarProps) {
  const [submitting, setSubmitting] = useState(false);
  const [submittedState, setSubmittedState] = useState<'useful' | 'negative' | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [category, setCategory] = useState<PilotFeedbackCategory>('missing_feature');
  const [rating, setRating] = useState<number>(3);
  const [comment, setComment] = useState('');

  async function handleQuickUseful() {
    if (submitting || submittedState === 'useful') return;
    setSubmitting(true);
    try {
      await submitPilotFeedback({
        session_id: sessionId ?? null,
        run_id: runId ?? null,
        message_id: messageId ?? null,
        category: 'useful',
        rating: 5,
        comment: '',
      });
      setSubmittedState('useful');
      notification.success({
        title: '感谢反馈，已记录为有帮助',
        duration: 5,
        closable: true,
      });
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '反馈提交失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setSubmitting(false);
    }
  }

  function openDetailModal(defaultCategory: PilotFeedbackCategory, defaultRating: number) {
    setCategory(defaultCategory);
    setRating(defaultRating);
    setComment('');
    setModalOpen(true);
  }

  async function handleSubmitDetail() {
    if (submitting) return;
    setSubmitting(true);
    try {
      await submitPilotFeedback({
        session_id: sessionId ?? null,
        run_id: runId ?? null,
        message_id: messageId ?? null,
        category,
        rating: rating >= 1 && rating <= 5 ? rating : null,
        comment: comment.trim(),
      });
      setSubmittedState(category === 'useful' ? 'useful' : 'negative');
      setModalOpen(false);
      setComment('');
      notification.success({
        title: '反馈已收到，感谢协助优化产品',
        duration: 5,
        closable: true,
      });
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '反馈提交失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleQuickUseful()}
        disabled={submitting}
        title="这条回答有帮助"
        className={`inline-flex h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs transition-colors md:h-8 ${
          submittedState === 'useful'
            ? 'bg-emerald-50 text-emerald-600'
            : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-600'
        }`}
      >
        <span aria-hidden="true">👍</span>
        <span>{submittedState === 'useful' ? '已赞' : '有用'}</span>
      </button>
      <button
        type="button"
        onClick={() => openDetailModal('useless', 2)}
        disabled={submitting}
        title="这条回答不好用"
        className={`inline-flex h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs transition-colors md:h-8 ${
          submittedState === 'negative'
            ? 'bg-amber-50 text-amber-600'
            : 'text-slate-500 hover:bg-amber-50 hover:text-amber-600'
        }`}
      >
        <span aria-hidden="true">👎</span>
        <span>不好用</span>
      </button>
      <button
        type="button"
        onClick={() => openDetailModal('missing_feature', 3)}
        disabled={submitting}
        title="提出需求或改进建议"
        className="inline-flex h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs text-slate-500 transition-colors hover:bg-blue-50 hover:text-blue-600 md:h-8"
      >
        <span>提建议</span>
      </button>

      <Modal
        title="试点使用反馈"
        open={modalOpen}
        onCancel={() => !submitting && setModalOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setModalOpen(false)} disabled={submitting}>
            取消
          </Button>,
          <Button key="submit" type="primary" loading={submitting} onClick={() => void handleSubmitDetail()}>
            提交反馈
          </Button>,
        ]}
        destroyOnHidden
      >
        <div className="space-y-4 py-2">
          <div>
            <p className="mb-1 text-xs font-medium text-slate-600">反馈类型</p>
            <Select
              value={category}
              onChange={(val) => setCategory(val)}
              options={FEEDBACK_CATEGORY_OPTIONS}
              className="w-full"
            />
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-slate-600">本次体验评分</p>
            <Rate allowClear={false} value={rating} onChange={(val) => setRating(val || 1)} />
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-slate-600">具体说明（可选）</p>
            <Input.TextArea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="告诉我们哪里好用、不好用，或者还缺少什么能力..."
              maxLength={500}
              showCount
            />
          </div>
        </div>
      </Modal>
    </>
  );
}
