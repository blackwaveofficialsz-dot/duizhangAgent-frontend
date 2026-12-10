import { useState } from 'react';
import { Checkbox, Modal, notification } from 'antd';
import { useAuthStore } from '../store/authStore';

interface InviteAcceptModalProps {
  inviteCode: string | null;
  onClose: () => void;
}

export function InviteAcceptModal({ inviteCode, onClose }: InviteAcceptModalProps) {
  const { acceptWorkspaceInvite, loadWorkspaceState } = useAuthStore();
  const [acceptedNotice, setAcceptedNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleConfirm() {
    if (!inviteCode) return;
    if (!acceptedNotice) {
      notification.warning({
        title: '请先阅读并勾选《组织信息共享告知》',
        duration: 5,
        closable: true,
      });
      return;
    }
    setSubmitting(true);
    try {
      const msg = await acceptWorkspaceInvite(inviteCode, true);
      await loadWorkspaceState().catch(() => undefined);
      notification.success({
        title: msg || '已加入新工作空间，可在左下角工作空间列表切换',
        duration: 5,
        closable: true,
      });
      setAcceptedNotice(false);
      onClose();
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '接受邀请失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title="接受工作空间邀请"
      open={Boolean(inviteCode)}
      onCancel={() => !submitting && onClose()}
      onOk={() => void handleConfirm()}
      confirmLoading={submitting}
      okText="同意并加入"
      cancelText="暂不加入"
      destroyOnHidden
    >
      <div className="space-y-4 py-2">
        <p className="text-sm text-slate-600">
          你正在通过邀请码 <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-medium text-slate-800">{inviteCode}</span> 加入企业子组织。
        </p>
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          <p className="font-semibold">《组织信息共享告知》</p>
          <p className="mt-1">
            加入后，你在该子组织知识库和组织共享空间内沉淀的内容属于组织共享信息，本子组织获授权成员可以查看；你的个人空间对话与个人记忆仍保持独立隔离。
          </p>
        </div>
        <Checkbox
          checked={acceptedNotice}
          onChange={(e) => setAcceptedNotice(e.target.checked)}
        >
          <span className="text-xs text-slate-700">
            我已知晓并同意上述《组织信息共享告知》
          </span>
        </Checkbox>
      </div>
    </Modal>
  );
}
