import { useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, MessageSquare, Send } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Textarea } from '../components/ui/Input';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { isValidEmail } from '../utils/validation';

interface ContactErrors {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
}

export function ContactPage() {
  useDocumentTitle('Contact Us');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<ContactErrors>({});
  const [submittedData, setSubmittedData] = useState<{
    name: string;
    email: string;
    subject: string;
  } | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: ContactErrors = {};

    if (!name.trim()) nextErrors.name = 'Please enter your name.';
    if (!isValidEmail(email)) nextErrors.email = 'Please enter a valid email address.';
    if (!subject.trim()) nextErrors.subject = 'Please enter a subject.';
    if (message.trim().length < 10) {
      nextErrors.message = 'Please enter a message of at least 10 characters.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmittedData({
      name: name.trim(),
      email: email.trim(),
      subject: subject.trim(),
    });
  };

  const handleReset = () => {
    setName('');
    setEmail('');
    setSubject('');
    setMessage('');
    setErrors({});
    setSubmittedData(null);
  };

  return (
    <div>
      <section className="border-b border-slate-200 bg-slate-50/70 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Badge variant="teal" className="mb-4">
              Contact MediSmart AI
            </Badge>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Get in touch with our team.
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-slate-600">
              Have questions about Phase 1, clinical partnerships, or upcoming Phase 2 features? Send
              us a message below.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Contact info column */}
            <div className="space-y-5 lg:col-span-5">
              <Card className="bg-slate-50/60">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
                    <Mail className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      General Inquiries (Sample)
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">hello@medismart-ai.example</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Sample contact address for Phase 1 UI
                    </p>
                  </div>
                </div>
              </Card>

              <Card className="bg-slate-50/60">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
                    <Clock className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Support Hours (Sample)
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">Monday – Friday, 8:00 AM – 6:00 PM</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Please do not submit confidential medical records in this preview form.
                    </p>
                  </div>
                </div>
              </Card>

              <Card className="bg-slate-50/60">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
                    <MapPin className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Digital Health Studio (Sample)
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      450 Clinical Innovation Way, Suite 300
                    </p>
                  </div>
                </div>
              </Card>
            </div>

            {/* Form column */}
            <div className="lg:col-span-7">
              <Card padding="lg">
                {submittedData ? (
                  <div className="py-6 text-center sm:text-left">
                    <div className="inline-flex h-12 w-12 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
                      <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <h2 className="mt-4 font-display text-2xl font-bold text-slate-900">
                      Message Preview Received
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      Thank you, <strong>{submittedData.name}</strong>. Your inquiry regarding{' '}
                      <strong>“{submittedData.subject}”</strong> ({submittedData.email}) passed
                      frontend validation.
                    </p>
                    <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                      <strong>Phase 1 Note:</strong> No email or backend request was dispatched.
                      Live contact delivery will be connected in Phase 2.
                    </div>
                    <div className="mt-6">
                      <Button variant="outline" onClick={handleReset}>
                        Send Another Message
                      </Button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} noValidate className="space-y-5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="h-4 w-4 text-teal-600" aria-hidden="true" />
                        <h2 className="font-display text-lg font-bold text-slate-900">
                          Send a Message
                        </h2>
                      </div>
                      <Badge variant="neutral">Frontend Only</Badge>
                    </div>

                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                      <Input
                        id="contact-name"
                        label="Name"
                        placeholder="Alex Morgan"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        error={errors.name}
                        required
                      />
                      <Input
                        id="contact-email"
                        label="Email"
                        type="email"
                        placeholder="alex@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        error={errors.email}
                        required
                      />
                    </div>

                    <Input
                      id="contact-subject"
                      label="Subject"
                      placeholder="Question about MediSmart AI"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      error={errors.subject}
                      required
                    />

                    <Textarea
                      id="contact-message"
                      label="Message"
                      placeholder="How can our team help you?"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      error={errors.message}
                      required
                    />

                    <div className="flex flex-col items-start justify-between gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
                      <p className="text-xs text-slate-500">
                        Phase 1 preview form — no data is transmitted to a server.
                      </p>
                      <Button
                        type="submit"
                        variant="primary"
                        rightIcon={<Send className="h-4 w-4" aria-hidden="true" />}
                      >
                        Submit
                      </Button>
                    </div>
                  </form>
                )}
              </Card>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
