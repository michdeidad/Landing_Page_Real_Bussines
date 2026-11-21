import { Link } from "wouter";
import { ArrowLeft, Database, LockKeyhole, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-12 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-4xl">
        <Link href="/">
          <Button variant="outline" className="mb-10"><ArrowLeft className="mr-2 h-4 w-4" /> Volver al sitio</Button>
        </Link>
        <Card className="border-border bg-card p-6 shadow-2xl sm:p-10">
          <Badge className="mb-5 border-primary/30 bg-primary/10 text-primary"><ShieldCheck className="mr-1.5 h-3.5 w-3.5" /> Privacidad y confianza</Badge>
          <h1 className="font-heading text-3xl font-black uppercase tracking-tight sm:text-5xl">Política de privacidad</h1>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">Última actualización: octubre de 2026. Esta política explica, de forma sencilla, cómo funciona la experiencia de cotización de Forros Dynamic.</p>

          <div className="mt-10 space-y-8 text-sm leading-relaxed text-muted-foreground">
            <section>
              <h2 className="mb-2 flex items-center font-heading text-xl font-bold text-foreground"><Database className="mr-2 h-5 w-5 text-primary" /> Datos que solicitamos</h2>
              <p>El catálogo puede explorarse sin crear una cuenta. Cuando eliges cotizar por WhatsApp, el mensaje se prepara en tu dispositivo y tú decides si deseas enviarlo. No solicitamos contraseñas, datos bancarios ni información financiera en este sitio.</p>
            </section>
            <section>
              <h2 className="mb-2 flex items-center font-heading text-xl font-bold text-foreground"><LockKeyhole className="mr-2 h-5 w-5 text-primary" /> Protección técnica</h2>
              <p>La plataforma utiliza conexión segura, cookies de sesión protegidas, políticas de contenido, validación de entradas y almacenamiento limitado de imágenes. El panel administrativo está restringido y no debe compartirse con terceros.</p>
            </section>
            <section>
              <h2 className="mb-2 flex items-center font-heading text-xl font-bold text-foreground"><Trash2 className="mr-2 h-5 w-5 text-primary" /> Favoritos locales</h2>
              <p>Las combinaciones que guardas como favoritas permanecen únicamente en el almacenamiento local de tu navegador para facilitar tu próxima visita. Puedes borrarlas desde el control de favoritos del catálogo o limpiando los datos del sitio en tu navegador.</p>
            </section>
            <section>
              <h2 className="mb-2 font-heading text-xl font-bold text-foreground">Contacto</h2>
              <p>Para preguntas sobre privacidad o solicitudes relacionadas con una cotización, contacta al equipo de Forros Dynamic por los canales oficiales mostrados en el sitio.</p>
            </section>
          </div>
        </Card>
      </div>
    </main>
  );
}
