import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDateTime } from '../utils/formatters';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';

export const PendingApprovalPage: React.FC = () => {
  const { user, approvalRequests } = useApp();
  const req = approvalRequests.find((r) => r.uid === user.uid);
  const status = req?.status ?? user.approvalStatus;

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${
              status === 'approved'
                ? 'bg-emerald-50 text-emerald-700'
                : status === 'rejected'
                ? 'bg-red-50 text-red-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {status === 'approved' ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : status === 'rejected' ? (
              <XCircle className="h-5 w-5" />
            ) : (
              <Clock className="h-5 w-5" />
            )}
          </div>
          <div>
            <Badge
              variant={status === 'approved' ? 'success' : status === 'rejected' ? 'danger' : 'warning'}
              className="mb-1"
            >
              {status === 'approved'
                ? 'Approved'
                : status === 'rejected'
                ? 'Request Rejected'
                : 'Pending Administrator Approval'}
            </Badge>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
              Municipal Officer Access Status
            </h1>
          </div>
        </div>

        <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {status === 'approved'
            ? 'Your municipal officer account has been approved. You can now review citizen complaints, monitor government parking revenue, and view city heatmaps.'
            : status === 'rejected'
            ? 'Your municipal officer request was not approved by the administrator. Please contact your civic office or submit updated details.'
            : 'Your registration has been received and is awaiting administrator verification. Until approved, municipal complaints, government parking revenue, and review controls remain restricted.'}
        </p>

        <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5 dark:border-slate-800 dark:bg-slate-800/60">
          <div className="flex justify-between">
            <span className="text-slate-500">Applicant</span>
            <span className="font-medium text-slate-900 dark:text-white">{user.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Department</span>
            <span className="font-medium text-slate-900 dark:text-white">
              {req?.department ?? user.department ?? 'Traffic & Mobility'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Office</span>
            <span className="font-medium text-slate-900 dark:text-white">
              {req?.organization ?? user.organization ?? 'Municipal Office'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Employee ID</span>
            <span className="font-mono font-medium text-slate-900 dark:text-white">
              {req?.employeeId ?? user.employeeId ?? '—'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Submitted</span>
            <span className="text-slate-700 dark:text-slate-200">
              {formatDateTime(req?.requestedAt ?? user.createdAt)}
            </span>
          </div>
          {req?.note && (
            <div className="pt-1.5 border-t border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              <strong>Admin note:</strong> {req.note}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {status === 'approved' && (
            <Link to="/municipal">
              <Button variant="teal" size="sm">
                <ShieldCheck className="h-3.5 w-3.5" />
                Open Municipal Officer Dashboard
              </Button>
            </Link>
          )}
          <Link to="/driver">
            <Button variant="outline" size="sm">Go to Citizen Portal</Button>
          </Link>
        </div>
      </div>
    </div>
  );
};
