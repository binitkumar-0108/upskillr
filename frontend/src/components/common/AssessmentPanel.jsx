import { useEffect, useState } from 'react';
import { assessmentService } from '../../api/assessmentService';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from './LoadingSpinner';
import { CheckCircle, Circle, RotateCcw, Trophy, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';

export default function AssessmentPanel({ courseId, assessmentId, onAssessmentPassed }) {
  const { markAssessmentComplete, isAssessmentCompleted } = useAuth();
  const [assessment, setAssessment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let current = true;
    setLoading(true); setError(''); setResult(null); setAnswers({});
    assessmentService.getById(assessmentId)
      .then((data) => { if (current) setAssessment(data); })
      .catch((err) => { if (current) setError(err.response?.data?.message || 'This assessment is not available yet'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [assessmentId]);

  const answeredCount = assessment ? assessment.questions.filter((q) => answers[q.order] !== undefined).length : 0;
  const allAnswered = assessment ? answeredCount === assessment.questions.length : false;
  const passed = result ? result.attempt.passed : isAssessmentCompleted(courseId, assessmentId);

  const handleSubmit = async () => {
    if (!assessment || !allAnswered) return;
    setSubmitting(true);
    try {
      const payload = assessment.questions.map((question) => ({ order: question.order, selectedIndex: answers[question.order] }));
      const data = await assessmentService.submitAttempt(assessmentId, payload);
      setResult(data);
      markAssessmentComplete(courseId, assessmentId, { bestPercentage: data.bestPercentage, passed: data.attempt.passed });
      toast.success(data.attempt.passed ? `Passed with ${data.attempt.percentage}%` : `Scored ${data.attempt.percentage}% — try again`);
      if (data.attempt.passed) onAssessmentPassed?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not submit your answers');
    } finally {
      setSubmitting(false);
    }
  };

  const retry = () => { setAnswers({}); setResult(null); };

  if (loading) return <div className="flex justify-center py-24"><LoadingSpinner size="lg" /></div>;
  if (error) return <div className="bg-pg-surface border border-ui-border rounded-lg p-8 text-center text-sm text-ink-muted">{error}</div>;
  if (!assessment) return null;

  const resultFor = (order) => result?.results?.find((row) => row.order === order);
  const scoreCard = result ? (
    <div className="bg-pg-surface border border-ui-border rounded-lg p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className={`w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center flex-shrink-0 ${
            result.attempt.passed ? 'border-st-success/40 bg-st-success-b text-st-success' : 'border-st-danger/40 bg-st-danger-b text-st-danger'
          }`}>
            <span className="text-lg font-semibold leading-none">{result.attempt.percentage}%</span>
            <span className="text-2xs mt-0.5">score</span>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink">
              {result.attempt.score} of {result.attempt.total} answers correct
            </p>
            <p className={`text-xs mt-0.5 flex items-center gap-1.5 ${result.attempt.passed ? 'text-st-success' : 'text-st-danger'}`}>
              {result.attempt.passed
                ? <><Trophy className="w-3.5 h-3.5" /> Passed — {assessment.passingScore}% needed</>
                : <><XCircle className="w-3.5 h-3.5" /> Not passed — you need {assessment.passingScore}%{assessment.lectureNumber ? ' to unlock the next lecture' : ' to pass'}</>}
            </p>
            {assessment.attemptCount > 1 && (
              <p className="text-2xs text-ink-muted mt-1">Best so far: {Math.max(assessment.bestPercentage ?? 0, result.bestPercentage ?? 0)}%</p>
            )}
          </div>
        </div>
        <button onClick={retry} className="btn-secondary btn-sm flex items-center gap-1.5">
          <RotateCcw className="w-3.5 h-3.5" /> Try again
        </button>
      </div>
    </div>
  ) : null;

  return (
    <div className="space-y-4">
      <div className="bg-pg-surface border border-ui-border rounded-lg p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-2xs text-ink-muted uppercase tracking-wide">{assessment.videoId ? `Lecture ${assessment.lectureNumber} quiz` : 'Final assessment'}</p>
            <h2 className="text-base font-semibold text-ink mt-1">{assessment.title || 'Knowledge check'}</h2>
            <p className="text-xs text-ink-muted mt-1">
              {assessment.questions.length} questions · pass mark {assessment.passingScore}%
            </p>
          </div>
          <div className="text-right">
            {assessment.bestPercentage !== null && (
              <span className={`badge ${assessment.passed ? 'badge-green' : 'badge-blue'}`}>Best {assessment.bestPercentage}%</span>
            )}
            {assessment.attemptCount > 0 && (
              <p className="text-2xs text-ink-muted mt-1">{assessment.attemptCount} attempt{assessment.attemptCount === 1 ? '' : 's'} so far</p>
            )}
          </div>
        </div>
      </div>

      {passed && !result && (
        <div className="flex items-center gap-2 rounded-lg border border-st-success/20 bg-st-success-b px-4 py-3 text-sm text-st-success">
          <CheckCircle className="w-4 h-4" /> You have already passed this {assessment.videoId ? 'quiz' : 'assessment'}. Retry any time to improve your score.
        </div>
      )}

      {assessment.questions.map((question) => {
        const selected = answers[question.order];
        const graded = resultFor(question.order);
        return (
          <div key={question.order} className="bg-pg-surface border border-ui-border rounded-lg p-4">
            <p className="text-sm font-medium text-ink">
              <span className="text-ink-muted mr-1.5">Q{question.order}.</span>{question.prompt}
            </p>
            <div className="mt-3 space-y-2">
              {question.options.map((option, index) => {
                const isSelected = selected === index;
                const isCorrectOption = graded ? index === graded.correctIndex : false;
                const isWrongSelection = graded ? isSelected && !graded.correct : false;
                const base = 'flex items-start gap-2.5 p-2.5 rounded border text-sm transition-colors';
                const tone = isCorrectOption
                  ? 'border-st-success/40 bg-st-success-b text-ink'
                  : isWrongSelection
                    ? 'border-st-danger/40 bg-st-danger-b text-ink'
                    : graded
                      ? 'border-ui-border text-ink-secondary opacity-80'
                      : isSelected
                        ? 'border-accent/50 bg-accent/5 text-ink'
                        : 'border-ui-border hover:border-accent/40 text-ink-secondary';
                return (
                  <label key={index} className={`${base} ${tone} ${graded ? 'cursor-default' : 'cursor-pointer'}`}>
                    <input
                      type="radio"
                      className="mt-0.5 accent-accent"
                      name={`q-${question.order}`}
                      checked={isSelected}
                      disabled={Boolean(result) || submitting}
                      onChange={() => setAnswers((prev) => ({ ...prev, [question.order]: index }))}
                    />
                    <span className="flex-1">
                      <span className="font-medium text-ink-muted mr-1.5">{'ABCD'[index]}.</span>{option}
                      {graded && isCorrectOption && <span className="ml-2 text-2xs font-medium text-st-success">correct answer</span>}
                      {graded && isSelected && !isCorrectOption && <span className="ml-2 text-2xs font-medium text-st-danger">your answer</span>}
                    </span>
                  </label>
                );
              })}
            </div>
            {graded && (
              <div className="mt-2.5 space-y-1 border-t border-ui-border pt-2.5 text-2xs">
                <p className={`flex items-center gap-1.5 font-medium ${graded.correct ? 'text-st-success' : 'text-st-danger'}`}>
                  {graded.correct ? <CheckCircle className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                  {graded.correct ? 'You answered correctly' : 'You answered incorrectly'}
                </p>
                <p className="text-ink-secondary">
                  Your answer: <span className="font-medium text-ink">{'ABCD'[graded.selectedIndex]}. {question.options[graded.selectedIndex]}</span>
                </p>
                <p className="text-ink-secondary">
                  Correct answer: <span className="font-medium text-st-success">{'ABCD'[graded.correctIndex]}. {question.options[graded.correctIndex]}</span>
                </p>
              </div>
            )}
          </div>
        );
      })}

      {scoreCard}

      {!result && (
        <div className="bg-pg-surface border border-ui-border rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-muted">{answeredCount} of {assessment.questions.length} answered</p>
          <button onClick={handleSubmit} disabled={!allAnswered || submitting} className="btn-primary btn-sm disabled:opacity-40">
            {submitting ? 'Submitting…' : 'Submit answers'}
          </button>
        </div>
      )}
    </div>
  );
}
