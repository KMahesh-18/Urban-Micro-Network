import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  createIncidentReport,
  removeDemoScenarioReports,
  updateIncidentReview,
} from '../../services/dataService';
import { Button } from '../ui/Button';

const STEPS = [
  { num: 1, title: 'Citizen reports blocked drain', detail: 'Submits unverified stormwater drain & waterlogging report near Brigade Road.' },
  { num: 2, title: 'Report appears on Municipal Map', detail: 'Shows as Pending Review with a distinct drainage marker.' },
  { num: 3, title: 'Enable Simulated Traffic Heatmap', detail: 'Official sees high simulated evening vehicle activity near the report.' },
  { num: 4, title: 'Assign to Drainage Department', detail: 'Status becomes Assigned with a timestamped review note.' },
  { num: 5, title: 'Citizen checks updated status', detail: 'Citizen tracks progress using the Report ID and sees the assignment.' },
  { num: 6, title: 'Mark Resolved after inspection', detail: 'Official closes the report with an inspection note; marker turns green.' },
];

export const GuidedCivicDemoBar: React.FC = () => {
  const { guidedDemo, setGuidedDemo, switchDemoRole, notify } = useApp();
  const navigate = useNavigate();

  if (!guidedDemo.active) return null;

  const currentMeta = STEPS[Math.min(STEPS.length - 1, Math.max(0, guidedDemo.step - 1))];

  const runNextStep = async () => {
    const next = guidedDemo.step + 1;
    try {
      if (next === 1) {
        switchDemoRole('driver');
        const created = await createIncidentReport({
          title: 'Blocked stormwater drain causing road waterlogging (Demo)',
          category: 'stormwater_drain',
          severity: 'high',
          description:
            'Guided demo scenario: Debris-blocked roadside drain near Brigade Road – Rest House Junction causing standing water in the left lane.',
          lat: 12.9735,
          lng: 77.6075,
          address: 'Brigade Road – Rest House Junction (Demo Scenario)',
          reporterLabel: 'Citizen Report',
          reporterRole: 'citizen',
          isDemoScenario: true,
        });
        setGuidedDemo({
          active: true,
          step: 1,
          reportId: created.id,
          reportCode: created.reportCode,
        });
        navigate('/reports');
        notify({
          type: 'success',
          title: `Step 1 complete — ${created.reportCode} submitted`,
          message: 'Created as unverified / Pending Review using the real report workflow.',
        });
      } else if (next === 2) {
        switchDemoRole('municipal');
        setGuidedDemo((prev) => ({ ...prev, step: 2 }));
        navigate('/municipal');
        notify({
          type: 'info',
          title: 'Step 2: Municipal map opened',
          message: 'Your demo drainage report is highlighted as Pending Review.',
        });
      } else if (next === 3) {
        switchDemoRole('municipal');
        setGuidedDemo((prev) => ({ ...prev, step: 3 }));
        navigate('/municipal');
        notify({
          type: 'info',
          title: 'Step 3: Simulated traffic heatmap enabled',
          message: 'Evening peak (6 PM) simulated vehicle counts highlight high nearby activity.',
        });
      } else if (next === 4 && guidedDemo.reportId) {
        switchDemoRole('municipal');
        await updateIncidentReview({
          incidentId: guidedDemo.reportId,
          status: 'assigned',
          actorRole: 'municipal',
          actorApprovalStatus: 'approved',
          actorLabel: 'Municipal Officer (Demo)',
          assignedDepartment: 'Drainage Department',
          note: 'High simulated corridor traffic nearby. Desilting crew assigned for urgent clearing.',
          verificationStatus: 'verified',
        });
        setGuidedDemo((prev) => ({ ...prev, step: 4 }));
        navigate('/municipal');
        notify({
          type: 'success',
          title: 'Step 4: Assigned to Drainage Department',
          message: 'Timestamped status history updated.',
        });
      } else if (next === 5) {
        switchDemoRole('driver');
        setGuidedDemo((prev) => ({ ...prev, step: 5 }));
        navigate('/reports');
        notify({
          type: 'info',
          title: 'Step 5: Citizen tracking view',
          message: `Tracking ${guidedDemo.reportCode} shows Assigned → Drainage Department.`,
        });
      } else if (next === 6 && guidedDemo.reportId) {
        switchDemoRole('municipal');
        await updateIncidentReview({
          incidentId: guidedDemo.reportId,
          status: 'resolved',
          actorRole: 'municipal',
          actorApprovalStatus: 'approved',
          actorLabel: 'Municipal Officer (Demo)',
          assignedDepartment: 'Drainage Department',
          note: 'Field inspection complete. Drain cleared and road waterlogging subsided.',
          verificationStatus: 'verified',
        });
        setGuidedDemo((prev) => ({ ...prev, step: 6 }));
        navigate('/municipal');
        notify({
          type: 'success',
          title: 'Step 6 complete — Report Resolved',
          message: 'Full 6-step civic reporting & traffic triage cycle verified.',
        });
      }
    } catch (err) {
      notify({
        type: 'error',
        title: 'Demo step error',
        message: err instanceof Error ? err.message : 'Unable to run step.',
      });
    }
  };

  const resetAndClose = () => {
    removeDemoScenarioReports();
    setGuidedDemo({ active: false, step: 0, reportId: null, reportCode: null });
    notify({ type: 'info', title: 'Guided demo scenario cleared' });
  };

  return (
    <div className="border-b border-teal-200 bg-teal-50/90 dark:border-teal-800 dark:bg-teal-950/60 no-print">
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-[11px] font-bold text-white">
            {guidedDemo.step === 0 ? '!' : guidedDemo.step}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-teal-950 dark:text-teal-100 flex flex-wrap items-center gap-1.5">
              <span>
                Guided Civic Demo (Simulated Data){guidedDemo.reportCode ? ` • ${guidedDemo.reportCode}` : ''}
              </span>
              <span className="font-normal text-teal-800 dark:text-teal-300">
                — {guidedDemo.step === 0 ? 'Ready to start 6-step walkthrough' : `Step ${guidedDemo.step}/6: ${currentMeta.title}`}
              </span>
            </p>
            <p className="text-[11px] text-teal-800/90 dark:text-teal-200/80">
              {guidedDemo.step === 0
                ? 'Walk through citizen reporting → map triage → simulated traffic heatmap → Drainage Dept assignment → citizen tracking → resolution.'
                : currentMeta.detail}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {guidedDemo.step < 6 ? (
            <Button variant="teal" size="sm" onClick={runNextStep}>
              {guidedDemo.step === 0 ? (
                <>
                  <Play className="h-3 w-3" /> Start Step 1
                </>
              ) : (
                <>
                  Next: Step {guidedDemo.step + 1} <ArrowRight className="h-3 w-3" />
                </>
              )}
            </Button>
          ) : (
            <Button variant="primary" size="sm" onClick={resetAndClose}>
              <CheckCircle2 className="h-3 w-3" /> Finish & Clean Up
            </Button>
          )}
          <button
            onClick={resetAndClose}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-teal-300 text-teal-800 hover:bg-teal-100 dark:border-teal-700 dark:text-teal-200 dark:hover:bg-teal-900 cursor-pointer"
            title="Exit & remove demo scenario report"
            aria-label="Exit guided demo"
          >
            {guidedDemo.step === 6 ? <RotateCcw className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
