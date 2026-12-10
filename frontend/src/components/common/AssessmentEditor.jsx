import { useEffect, useState } from 'react';
import { assessmentService } from '../../api/assessmentService';
import Modal from './Modal';
import LoadingSpinner from './LoadingSpinner';
import { Plus, Trash2, Save } from 'lucide-react';
import toast from 'react-hot-toast';

const blankQuestion = () => ({ prompt: '', options: ['', '', '', ''], correctIndex: 0 });
const blankForm = () => ({ title: '', passingScore: 60, videoId: '', questions: [blankQuestion()] });
const defaultTitle = (lecture) => (lecture ? `Quiz: ${lecture.title}` : '');

/**
 * Instructor authoring modal.
 * Without a lecture, it writes the final assessment of the course.
 * With a lecture, it writes that video's quiz and locks the quiz to the video.
 */
export default function AssessmentEditor({ open, courseId, assessment, lecture = null, onClose, onSaved }) {
  const [form, setForm] = useState(blankForm());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const isQuiz = Boolean(lecture);
  const label = isQuiz ? 'quiz' : 'assessment';

  useEffect(() => {
    if (!open) return undefined;
    let current = true;
    setLoadError('');

    if (!assessment) {
      setForm({ ...blankForm(), title: defaultTitle(lecture), videoId: lecture?._id || '' });
      setLoading(false);
      return () => { current = false; };
    }

    setLoading(true);
    assessmentService.getManaged(assessment._id)
      .then((data) => {
        if (!current) return;
        setForm({
          title: data.title || '',
          passingScore: data.passingScore ?? 60,
          videoId: data.videoId || '',
          questions: data.questions.length
            ? data.questions.map((question) => ({
              prompt: question.prompt,
              options: [...question.options],
              correctIndex: question.correctIndex,
            }))
            : [blankQuestion()],
        });
      })
      .catch((err) => { if (current) setLoadError(err.response?.data?.message || `Could not load this ${label}`); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [open, assessment?._id, lecture?._id]);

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
    if (!form.title.trim()) return toast.error(`${isQuiz ? 'Quiz' : 'Assessment'} title is required`);
    if (form.questions.some((question) => !question.prompt.trim())) return toast.error('Every question needs a question text');
    if (form.questions.some((question) => question.options.some((option) => !option.trim()))) return toast.error('Every question needs four filled options');
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        passingScore: Number(form.passingScore),
        videoId: isQuiz ? lecture._id : null,
        questions: form.questions.map((question) => ({
          prompt: question.prompt.trim(),
          options: question.options.map((option) => option.trim()),
          correctIndex: question.correctIndex,
        })),
      };
      if (assessment) await assessmentService.update(assessment._id, payload);
      else await assessmentService.create(courseId, payload);
      toast.success(assessment
        ? `${isQuiz ? 'Quiz' : 'Assessment'} updated`
        : `${isQuiz ? 'Quiz' : 'Assessment'} added`);
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || `Could not save the ${label}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!assessment) return;
    if (!window.confirm(`Delete this ${label} and all learner attempts for it?`)) return;
    setSaving(true);
    try {
      await assessmentService.remove(assessment._id);
      toast.success(`${isQuiz ? 'Quiz' : 'Assessment'} removed`);
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || `Could not remove the ${label}`);
    } finally {
      setSaving(false);
    }
  };

  const modalTitle = assessment
    ? `Edit ${label}`
    : isQuiz ? `Add quiz for "${lecture.title}"` : 'Add final assessment';

  return (
    <Modal open={open} onClose={onClose} title={modalTitle} size="lg">
      {loading ? (
        <div className="py-10 flex justify-center"><LoadingSpinner /></div>
      ) : loadError ? (
        <p className="py-8 text-center text-sm text-st-danger">{loadError}</p>
      ) : (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="field-group sm:col-span-2">
              <span className="field-label">{isQuiz ? 'Quiz' : 'Assessment'} title *</span>
              <input className="field" placeholder={isQuiz ? 'e.g. Quiz: React Hooks' : 'e.g. Final course assessment'}
                value={form.title} onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))} />
            </label>
            <label className="field-group">
              <span className="field-label">Pass mark (%)</span>
              <input type="number" min="1" max="100" className="field"
                value={form.passingScore} onChange={(event) => setForm((prev) => ({ ...prev, passingScore: event.target.value }))} />
            </label>
          </div>

          <p className="text-xs text-ink-muted">
            {isQuiz
              ? `This quiz opens after the learner marks "${lecture.title}" complete.`
              : 'This final assessment appears after all videos in the course. Videos added later still come before it.'}
          </p>

          <div className="max-h-[50vh] overflow-y-auto pr-1 space-y-3">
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
              {assessment && <button type="button" onClick={handleDelete} disabled={saving} className="btn-danger btn-sm">Delete</button>}
              <button type="button" onClick={onClose} className="btn-secondary btn-sm">Cancel</button>
              <button type="button" onClick={handleSave} disabled={saving} className="btn-primary btn-sm flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : assessment ? `Save ${label}` : `Add ${label}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
