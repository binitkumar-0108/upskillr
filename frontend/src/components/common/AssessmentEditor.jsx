import { useEffect, useState } from 'react';
import { assessmentService } from '../../api/assessmentService';
import Modal from './Modal';
import LoadingSpinner from './LoadingSpinner';
import { Plus, Trash2, Save } from 'lucide-react';
import toast from 'react-hot-toast';

const blankQuestion = () => ({ prompt: '', options: ['', '', '', ''], correctIndex: 0 });

/**
 * Instructor authoring modal for a lecture's assessment.
 * Every question, its four options and the correct answer are typed by the instructor
 * and saved to MongoDB; nothing is hard-coded in the app.
 */
export default function AssessmentEditor({ open, video, onClose, onSaved }) {
  const [form, setForm] = useState({ title: '', passingScore: 60, questions: [blankQuestion()] });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!open || !video) return;
    let current = true;
    setLoading(true); setLoadError('');
    assessmentService.getManaged(video._id)
      .then((data) => {
        if (!current) return;
        setForm({
          title: data.title || '',
          passingScore: data.passingScore ?? 60,
          questions: data.questions.length
            ? data.questions.map((question) => ({
              prompt: question.prompt,
              options: [...question.options],
              correctIndex: question.correctIndex,
            }))
            : [blankQuestion()],
        });
      })
      .catch((err) => {
        if (!current) return;
        if (err.response?.status === 404) {
          setForm({ title: video.title || '', passingScore: 60, questions: [blankQuestion()] });
        } else {
          setLoadError(err.response?.data?.message || 'Could not load this assessment');
        }
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [open, video?._id]);

  const setQuestion = (index, patch) => setForm((prev) => ({
    ...prev,
    questions: prev.questions.map((question, i) => (i === index ? { ...question, ...patch } : question)),
  }));

  const setOption = (questionIndex, optionIndex, value) => setForm((prev) => ({
    ...prev,
    questions: prev.questions.map((question, i) => (i === questionIndex
      ? { ...question, options: question.options.map((option, j) => (j === optionIndex ? value : option)) }
      : question)),
  }));

  const addQuestion = () => setForm((prev) => ({ ...prev, questions: [...prev.questions, blankQuestion()] }));

  const removeQuestion = (index) => setForm((prev) => {
    const next = prev.questions.filter((_, i) => i !== index);
    return { ...prev, questions: next.length ? next : [blankQuestion()] };
  });

  const handleSave = async () => {
    if (form.questions.some((question) => !question.prompt.trim())) return toast.error('Every question needs a question text');
    if (form.questions.some((question) => question.options.some((option) => !option.trim()))) return toast.error('Every question needs four filled options');
    setSaving(true);
    try {
      await assessmentService.saveManaged(video._id, {
        title: form.title.trim(),
        passingScore: Number(form.passingScore),
        questions: form.questions.map((question) => ({
          prompt: question.prompt.trim(),
          options: question.options.map((option) => option.trim()),
          correctIndex: question.correctIndex,
        })),
      });
      toast.success('Assessment saved');
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the assessment');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this assessment and all learner attempts for it?')) return;
    setSaving(true);
    try {
      await assessmentService.removeManaged(video._id);
      toast.success('Assessment removed');
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not remove the assessment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Assessment — ${video?.title || ''}`} size="lg">
      {loading ? (
        <div className="py-10 flex justify-center"><LoadingSpinner /></div>
      ) : loadError ? (
        <p className="py-8 text-center text-sm text-st-danger">{loadError}</p>
      ) : (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="field-group sm:col-span-2">
              <span className="field-label">Assessment title</span>
              <input className="field" placeholder="e.g. Knowledge check"
                value={form.title} onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))} />
            </label>
            <label className="field-group">
              <span className="field-label">Pass mark (%)</span>
              <input type="number" min="1" max="100" className="field"
                value={form.passingScore} onChange={(event) => setForm((prev) => ({ ...prev, passingScore: event.target.value }))} />
            </label>
          </div>

          <div className="max-h-[55vh] overflow-y-auto pr-1 space-y-3">
            {form.questions.map((question, questionIndex) => (
              <div key={questionIndex} className="border border-ui-border rounded-lg p-3 space-y-2.5">
                <div className="flex items-start gap-2">
                  <span className="text-xs font-medium text-ink-muted mt-2 w-6 flex-shrink-0">Q{questionIndex + 1}</span>
                  <input className="field flex-1" placeholder="Question text"
                    value={question.prompt} onChange={(event) => setQuestion(questionIndex, { prompt: event.target.value })} />
                  <button type="button" onClick={() => removeQuestion(questionIndex)}
                    className="btn-icon text-st-danger hover:bg-st-danger-b" title="Remove question">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="pl-8 space-y-1.5">
                  {question.options.map((option, optionIndex) => (
                    <label key={optionIndex} className="flex items-center gap-2">
                      <input type="radio"
                        className="accent-accent"
                        name={`correct-${questionIndex}`}
                        checked={question.correctIndex === optionIndex}
                        onChange={() => setQuestion(questionIndex, { correctIndex: optionIndex })}
                        title="Mark as the correct answer" />
                      <span className="text-2xs font-medium text-ink-muted w-3">{'ABCD'[optionIndex]}</span>
                      <input className="field flex-1 text-sm py-1.5" placeholder={`Option ${'ABCD'[optionIndex]}`}
                        value={option} onChange={(event) => setOption(questionIndex, optionIndex, event.target.value)} />
                    </label>
                  ))}
                  <p className="text-2xs text-ink-muted">Select the radio button next to the correct answer.</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ui-border pt-3">
            <button type="button" onClick={addQuestion} className="btn-secondary btn-sm">
              <Plus className="w-3.5 h-3.5" /> Add question
            </button>
            <div className="flex items-center gap-2">
              <button type="button" onClick={handleDelete} disabled={saving} className="btn-danger btn-sm">Delete</button>
              <button type="button" onClick={onClose} className="btn-secondary btn-sm">Cancel</button>
              <button type="button" onClick={handleSave} disabled={saving} className="btn-primary btn-sm flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save assessment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
