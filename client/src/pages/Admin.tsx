import React, { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Link } from "wouter";
import {
  Lock,
  Plus,
  Trash2,
  Star,
  ArrowLeft,
  ShieldCheck,
  Image as ImageIcon,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  X,
  LogOut,
  Loader2,
} from "lucide-react";
import { categoryLabel } from "@/lib/catalog";
import {
  formatBytes,
  isAcceptedImage,
  optimizeImageForUpload,
  MAX_INPUT_BYTES,
  type OptimizedImage,
} from "@/lib/imageOptimization";

export default function AdminPage() {
  const [secretKey, setSecretKey] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [loginMessage, setLoginMessage] = useState("");

  // Sesión local del administrador (cookie JWT). Se restaura al recargar.
  const { data: me, isLoading: isSessionLoading } = trpc.auth.me.useQuery(
    undefined,
    {
      retry: false,
      refetchOnWindowFocus: false,
    }
  );
  const isAuthenticated = me?.role === "admin";

  // New item form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageData, setImageData] = useState("");
  const [imageFileName, setImageFileName] = useState("");
  const [imageStats, setImageStats] = useState<OptimizedImage | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [category, setCategory] = useState<
    "asientos" | "volantes" | "puertas" | "techo" | "tapetes" | "accesorios"
  >("asientos");
  const [style, setStyle] = useState<
    "deportivo_racing" | "ejecutivo_elegante" | "personalizado_custom"
  >("deportivo_racing");
  const [tapeteType, setTapeteType] = useState<
    "" | "termoformado_3d" | "normal"
  >("");
  const [materials, setMaterials] = useState("");
  const [tags, setTags] = useState("");
  const [featured, setFeatured] = useState(0);
  const [editingId, setEditingId] = useState<number | null>(null);

  const utils = trpc.useUtils();

  // Query catalog list
  const { data: items, isLoading } = trpc.catalog.list.useQuery();

  // Inicio de sesión 100% local con la clave privada del servidor
  const loginMutation = trpc.auth.adminLogin.useMutation({
    onSuccess: () => {
      setIsVerifying(false);
      setLoginMessage("");
      // La clave ya no se necesita: el resto de la sesión usa la cookie httpOnly.
      setSecretKey("");
      toast.success("Acceso concedido al panel administrativo");
      utils.auth.me.invalidate();
    },
    onError: error => {
      setIsVerifying(false);
      const message = error.message.includes("Demasiados intentos")
        ? "Por seguridad, los intentos están temporalmente bloqueados. Espera unos minutos antes de volver a probar."
        : "No fue posible validar el acceso. Revisa la clave privada configurada en el servidor.";
      setLoginMessage(message);
      toast.error(message);
    },
  });

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => {
      setSecretKey("");
      utils.auth.me.setData(undefined, null);
      toast.success("Sesión de administrador cerrada");
    },
    onError: error => {
      toast.error(error.message || "No fue posible cerrar la sesión");
    },
  });

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setImageUrl("");
    setImageData("");
    setImageFileName("");
    setImageStats(null);
    setCategory("asientos");
    setStyle("deportivo_racing");
    setTapeteType("");
    setMaterials("");
    setTags("");
    setFeatured(0);
    setEditingId(null);
  };

  // Create mutation
  const createMutation = trpc.catalog.create.useMutation({
    onSuccess: () => {
      toast.success("¡Nuevo trabajo agregado con éxito al catálogo!");
      resetForm();
      utils.catalog.list.invalidate();
    },
    onError: err => {
      toast.error(err.message || "Error al guardar el trabajo");
    },
  });

  // Update mutation (editing an existing item)
  const updateMutation = trpc.catalog.update.useMutation({
    onSuccess: () => {
      toast.success("Trabajo actualizado correctamente");
      resetForm();
      utils.catalog.list.invalidate();
    },
    onError: err => {
      toast.error(err.message || "Error al actualizar el trabajo");
    },
  });

  // Delete mutation
  const deleteMutation = trpc.catalog.delete.useMutation({
    onSuccess: () => {
      toast.success("Trabajo eliminado del catálogo");
      utils.catalog.list.invalidate();
    },
    onError: err => {
      toast.error(err.message || "Error al eliminar");
    },
  });

  // Toggle featured mutation
  const toggleFeaturedMutation = trpc.catalog.toggleFeatured.useMutation({
    onSuccess: () => {
      toast.success("Estado destacado actualizado");
      utils.catalog.list.invalidate();
    },
  });

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretKey.trim()) {
      setLoginMessage("Escribe la clave privada configurada en el servidor.");
      toast.error("Por favor ingresa la clave de administrador");
      return;
    }
    setLoginMessage("");
    setIsVerifying(true);
    loginMutation.mutate({ secretKey });
  };

  /**
   * Valida y comprime la foto en el navegador antes de enviarla: máximo 15 MB
   * de entrada, lado mayor 1600 px y salida WebP (o JPEG si no hay soporte).
   */
  const handleImageFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    if (!isAcceptedImage(file)) {
      toast.error("Formato no compatible. Usa JPG, PNG, WEBP o HEIC.");
      input.value = "";
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      toast.error(
        `La imagen pesa ${formatBytes(file.size)} y el máximo es 15 MB.`
      );
      input.value = "";
      return;
    }

    setIsProcessingImage(true);
    setImageStats(null);
    setImageData("");
    setImageFileName("");

    try {
      const optimized = await optimizeImageForUpload(file);
      setImageData(optimized.dataUrl);
      setImageFileName(file.name);
      setImageStats(optimized);
      toast.success(
        `Imagen optimizada: ${formatBytes(optimized.originalBytes)} → ${formatBytes(optimized.optimizedBytes)}`
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "No se pudo procesar la imagen.";
      toast.error(message);
      input.value = "";
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isProcessingImage) {
      toast.error("Espera a que termine la optimización de la imagen.");
      return;
    }
    if (!title || (!imageUrl && !imageData && editingId === null)) {
      toast.error("Título y una fotografía son obligatorios");
      return;
    }

    const payload = {
      title,
      description,
      imageUrl: imageUrl || undefined,
      imageData: imageData || undefined,
      category,
      style,
      tapeteType: category === "tapetes" && tapeteType ? tapeteType : null,
      materials,
      tags,
      featured,
    };

    if (editingId !== null) {
      updateMutation.mutate({ ...payload, id: editingId });
      return;
    }

    createMutation.mutate(payload);
  };

  const startEdit = (item: NonNullable<typeof items>[number]) => {
    setEditingId(item.id);
    setTitle(item.title);
    setDescription(item.description || "");
    setImageUrl(item.imageUrl);
    setImageData("");
    setImageFileName("");
    setImageStats(null);
    setCategory(item.category);
    setStyle(item.style);
    setTapeteType((item.tapeteType as "" | "termoformado_3d" | "normal") || "");
    setMaterials(item.materials || "");
    setTags(item.tags || "");
    setFeatured(item.featured);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-background px-4 py-10 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-7xl">
        {/* Top bar with back to home */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 mb-8 border-b border-border gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/">
              <Button variant="outline" size="sm" className="space-x-2">
                <ArrowLeft className="w-4 h-4" />
                <span>Volver a la Tienda</span>
              </Button>
            </Link>
            <div>
              <h1 className="font-heading font-black text-lg sm:text-2xl tracking-wide flex items-center flex-wrap gap-1.5">
                <span className="text-primary glow-text">FORROS DYNAMIC</span>
                <span className="text-muted-foreground text-sm font-normal">
                  / Panel de Control
                </span>
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {isAuthenticated && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => logoutMutation.mutate()}
                disabled={logoutMutation.isPending}
                className="font-heading"
              >
                <LogOut className="w-4 h-4 mr-1.5" />
                Cerrar sesión
              </Button>
            )}
            <Badge
              variant="outline"
              className="font-mono text-xs border-primary/40 text-primary"
            >
              {isAuthenticated ? "SESSION_ACTIVE" : "AUTH_REQUIRED"}
            </Badge>
          </div>
        </div>

        {/* Not authenticated view: Password Gate */}
        {isSessionLoading ? (
          <div className="max-w-md mx-auto mt-16">
            <Card className="p-8 border border-border/80 shadow-sm bg-card rounded-2xl">
              <div className="flex flex-col items-center text-center gap-4 text-muted-foreground">
                <Lock className="w-8 h-8 text-primary animate-pulse" />
                <p className="text-sm font-mono uppercase tracking-widest">
                  Verificando sesión...
                </p>
              </div>
            </Card>
          </div>
        ) : !isAuthenticated ? (
          <div className="max-w-md mx-auto mt-16">
            <Card className="animate-[admin-card-in_420ms_cubic-bezier(0.23,1,0.32,1)] p-8 border border-border/80 shadow-2xl bg-card rounded-2xl">
              <div className="flex flex-col items-center text-center mb-6">
                <div className="animate-[security-pulse_2.6s_ease-in-out_infinite] w-14 h-14 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary mb-4 shadow-[0_0_20px_rgba(255,30,39,0.25)]">
                  <Lock className="w-7 h-7" />
                </div>
                <h2 className="text-2xl font-bold font-heading">
                  Acceso de Administrador
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Acceso restringido. Ingresa con la clave privada configurada
                  en el servidor (.env).
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                {loginMessage && (
                  <div
                    id="admin-login-alert"
                    role="alert"
                    aria-live="polite"
                    className="animate-[alert-in_220ms_cubic-bezier(0.23,1,0.32,1)] flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs leading-relaxed text-amber-200"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    <span>{loginMessage}</span>
                  </div>
                )}
                <div>
                  <Label
                    htmlFor="admin-key"
                    className="text-xs uppercase font-mono text-muted-foreground"
                  >
                    Clave Secreta
                  </Label>
                  <Input
                    id="admin-key"
                    type="password"
                    placeholder="••••••••••••"
                    value={secretKey}
                    onChange={e => setSecretKey(e.target.value)}
                    className="mt-1.5 bg-secondary/30"
                    autoComplete="current-password"
                    aria-describedby={
                      loginMessage ? "admin-login-alert" : undefined
                    }
                  />
                </div>

                <Button
                  type="submit"
                  disabled={isVerifying}
                  className="w-full bg-primary hover:bg-primary/90 text-white font-heading font-bold"
                >
                  {isVerifying ? "Verificando..." : "Ingresar al Panel"}
                </Button>
              </form>
            </Card>
          </div>
        ) : (
          /* Authenticated Dashboard View */
          <div className="space-y-10">
            {/* Quick Stat & Status HUD */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card className="p-4 bg-card border-border flex items-center space-x-4">
                <div className="p-3 bg-primary/10 text-primary rounded-xl">
                  <ImageIcon className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-2xl font-black font-heading">
                    {items?.length || 0}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Trabajos Publicados
                  </div>
                </div>
              </Card>

              <Card className="p-4 bg-card border-border flex items-center space-x-4">
                <div className="p-3 bg-primary/10 text-primary rounded-xl">
                  <Star className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-2xl font-black font-heading">
                    {items?.filter(i => i.featured === 1).length || 0}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Trabajos Destacados
                  </div>
                </div>
              </Card>

              <Card className="p-4 bg-card border-border flex items-center space-x-4">
                <div className="p-3 bg-green-500/10 text-green-500 rounded-xl">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-sm font-bold text-green-500">
                    Sesión Activa
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Modo Edición Habilitado
                  </div>
                </div>
              </Card>
            </div>

            {/* Form Section: Add / Edit Work */}
            <Card className="p-6 md:p-8 bg-card border-border shadow-lg rounded-2xl">
              <div className="flex items-center space-x-3 mb-6 pb-4 border-b border-border">
                {editingId !== null ? (
                  <Pencil className="w-5 h-5 text-primary" />
                ) : (
                  <Plus className="w-5 h-5 text-primary" />
                )}
                <h2 className="text-xl font-heading font-bold uppercase tracking-wider">
                  {editingId !== null
                    ? "Editar Trabajo del Catálogo"
                    : "Publicar Nuevo Trabajo en el Catálogo"}
                </h2>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <Label className="text-xs font-mono uppercase text-muted-foreground">
                      Título del Trabajo *
                    </Label>
                    <Input
                      placeholder="Ej: Tapetes Termoformados 3D en atrapamugre con bordes altos"
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      className="mt-1.5"
                      required
                    />
                  </div>

                  <div>
                    <Label className="text-xs font-mono uppercase text-muted-foreground">
                      Fotografía real del trabajo *
                    </Label>
                    <Input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                      disabled={isProcessingImage}
                      className="mt-1.5 cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1 file:text-xs file:font-bold file:text-white disabled:cursor-not-allowed disabled:opacity-60"
                      onChange={handleImageFileChange}
                    />
                    {isProcessingImage && (
                      <div className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-secondary/40 p-2 text-xs text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        Optimizando imagen…
                      </div>
                    )}
                    {!isProcessingImage && imageFileName && imageStats && (
                      <div className="mt-2 space-y-1.5">
                        <div className="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/10 p-2 text-xs text-primary">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span className="min-w-0 truncate">
                            {imageFileName} listo para subir
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-muted-foreground">
                          <span className="rounded-md border border-border bg-secondary/40 px-1.5 py-0.5">
                            Original {formatBytes(imageStats.originalBytes)}
                          </span>
                          <span aria-hidden="true">→</span>
                          <span className="rounded-md border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-primary">
                            Optimizada {formatBytes(imageStats.optimizedBytes)}
                          </span>
                          <span className="text-muted-foreground/80">
                            {imageStats.width}×{imageStats.height} ·{" "}
                            {imageStats.format === "image/webp"
                              ? "WEBP"
                              : "JPEG"}
                          </span>
                        </div>
                      </div>
                    )}
                    {imageData && (
                      <img
                        src={imageData}
                        alt="Preview de nueva fotografía"
                        className="mt-3 aspect-video w-full rounded-xl border border-border object-contain bg-secondary/20"
                      />
                    )}
                    <div className="mt-3 border-t border-border/60 pt-3">
                      <Label className="text-[11px] font-mono uppercase text-muted-foreground">
                        o usar una URL existente
                      </Label>
                      <Input
                        placeholder="https://... (URL pública de la imagen)"
                        value={imageUrl}
                        onChange={e => setImageUrl(e.target.value)}
                        className="mt-1.5"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      JPG, PNG, WEBP o HEIC, máximo 15 MB. La foto se optimiza
                      automáticamente a WEBP (lado mayor 1600 px) antes de
                      subirse; en el catálogo solo se guarda la URL pública.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  <div>
                    <Label className="text-xs font-mono uppercase text-muted-foreground">
                      Categoría de Elemento *
                    </Label>
                    <Select
                      value={category}
                      onValueChange={(val: any) => {
                        setCategory(val);
                        if (val !== "tapetes") setTapeteType("");
                      }}
                    >
                      <SelectTrigger className="mt-1.5">
                        <SelectValue placeholder="Seleccionar elemento" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="asientos">
                          Cojinería / Asientos
                        </SelectItem>
                        <SelectItem value="volantes">
                          Volantes / Timones
                        </SelectItem>
                        <SelectItem value="puertas">
                          Paneles de Puertas
                        </SelectItem>
                        <SelectItem value="techo">Techo & Starlight</SelectItem>
                        <SelectItem value="tapetes">Tapetes</SelectItem>
                        <SelectItem value="accesorios">Accesorios</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-mono uppercase text-muted-foreground">
                      Estilo Visual *
                    </Label>
                    <Select
                      value={style}
                      onValueChange={(val: any) => setStyle(val)}
                    >
                      <SelectTrigger className="mt-1.5">
                        <SelectValue placeholder="Seleccionar estilo" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="deportivo_racing">
                          Deportivo Racing (Diamante/Bicolor)
                        </SelectItem>
                        <SelectItem value="ejecutivo_elegante">
                          Ejecutivo / Elegante (Liso/Microperforado)
                        </SelectItem>
                        <SelectItem value="personalizado_custom">
                          Personalizado / Custom Especial
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-mono uppercase text-muted-foreground">
                      Destacar en Portada
                    </Label>
                    <Select
                      value={featured.toString()}
                      onValueChange={val => setFeatured(parseInt(val))}
                    >
                      <SelectTrigger className="mt-1.5">
                        <SelectValue placeholder="Destacar" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">
                          Sí (Destacado en Hero/Carrusel)
                        </SelectItem>
                        <SelectItem value="0">No (Catálogo Regular)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <Label className="text-xs font-mono uppercase text-muted-foreground">
                      Tipo de Tapete
                    </Label>
                    <Select
                      value={tapeteType || "no_aplica"}
                      onValueChange={val =>
                        setTapeteType(
                          val === "no_aplica"
                            ? ""
                            : (val as "termoformado_3d" | "normal")
                        )
                      }
                      disabled={category !== "tapetes"}
                    >
                      <SelectTrigger className="mt-1.5">
                        <SelectValue placeholder="Seleccionar tipo" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="no_aplica">
                          No aplica / Sin clasificar
                        </SelectItem>
                        <SelectItem value="termoformado_3d">
                          Tapetes Termoformados 3D
                        </SelectItem>
                        <SelectItem value="normal">Tapetes normales</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Solo para la categoría Tapetes. El material (ej.
                      atrapamugre u otros) puede ir en el título o en
                      Materiales.
                    </p>
                  </div>

                  <div>
                    <Label className="text-xs font-mono uppercase text-muted-foreground">
                      Materiales Utilizados
                    </Label>
                    <Input
                      placeholder="Ej: Sintético, Vinil Cuero, Vinil Ferro, Pranna, atrapamugre"
                      value={materials}
                      onChange={e => setMaterials(e.target.value)}
                      className="mt-1.5"
                    />
                  </div>

                  <div>
                    <Label className="text-xs font-mono uppercase text-muted-foreground">
                      Etiquetas de Búsqueda (Tags)
                    </Label>
                    <Input
                      placeholder="Ej: Tapetes, 3D, Atrapamugre, Accesorios, Deportivo"
                      value={tags}
                      onChange={e => setTags(e.target.value)}
                      className="mt-1.5"
                    />
                  </div>
                </div>

                <div>
                  <Label className="text-xs font-mono uppercase text-muted-foreground">
                    Descripción Técnica del Trabajo
                  </Label>
                  <Textarea
                    placeholder="Detalles del proceso, tipo de costura, tiempo de confección, etc."
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    className="mt-1.5"
                    rows={3}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="submit"
                    disabled={
                      isProcessingImage ||
                      createMutation.isPending ||
                      updateMutation.isPending
                    }
                    className="bg-primary hover:bg-primary/90 text-white font-heading font-bold px-8 py-2.5 rounded-xl shadow-[0_0_20px_rgba(255,30,39,0.3)]"
                  >
                    {isProcessingImage
                      ? "Optimizando imagen..."
                      : createMutation.isPending || updateMutation.isPending
                        ? "Guardando..."
                        : editingId !== null
                          ? "Guardar Cambios"
                          : "Publicar Trabajo"}
                  </Button>

                  {editingId !== null && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetForm}
                      className="font-heading font-bold"
                    >
                      <X className="w-4 h-4 mr-2" />
                      Cancelar Edición
                    </Button>
                  )}
                </div>
              </form>
            </Card>

            {/* List and Management of existing works */}
            <Card className="p-6 md:p-8 bg-card border-border shadow-lg rounded-2xl">
              <h2 className="text-xl font-heading font-bold uppercase tracking-wider mb-6 pb-4 border-b border-border">
                Gestión de Trabajos en Vivo ({items?.length || 0})
              </h2>

              {isLoading ? (
                <div className="text-center py-12 text-muted-foreground">
                  Cargando inventario...
                </div>
              ) : items && items.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {items.map(item => (
                    <Card
                      key={item.id}
                      className="overflow-hidden border-border bg-secondary/15 flex flex-col justify-between"
                    >
                      <div className="relative aspect-video w-full bg-black/40 overflow-hidden">
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                        />
                        {item.featured === 1 && (
                          <div className="absolute top-2 left-2 bg-primary text-white text-[10px] font-bold px-2 py-0.5 rounded shadow">
                            ★ DESTACADO
                          </div>
                        )}
                        <div className="absolute bottom-2 right-2 bg-black/70 backdrop-blur text-[10px] text-white px-2 py-0.5 rounded uppercase font-mono">
                          ID: #{item.id}
                        </div>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 mb-2">
                            <Badge
                              variant="outline"
                              className="text-[10px] uppercase font-mono capitalize"
                            >
                              {categoryLabel(item.category)}
                            </Badge>
                            <Badge
                              variant="secondary"
                              className="text-[10px] capitalize"
                            >
                              {item.style.replace("_", " ")}
                            </Badge>
                            {item.tapeteType && (
                              <Badge className="text-[10px] bg-primary/10 text-primary border-primary/30">
                                {item.tapeteType === "termoformado_3d"
                                  ? "Tapete 3D"
                                  : "Tapete normal"}
                              </Badge>
                            )}
                          </div>
                          <h3 className="font-heading font-bold text-sm text-foreground mb-1 line-clamp-1">
                            {item.title}
                          </h3>
                          <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
                            {item.description || "Sin descripción adicional."}
                          </p>
                          {item.materials && (
                            <p className="text-[11px] text-muted-foreground line-clamp-2 mb-3">
                              <span className="font-semibold text-foreground">
                                Materiales:{" "}
                              </span>
                              {item.materials}
                            </p>
                          )}
                        </div>

                        <div className="pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              toggleFeaturedMutation.mutate({
                                id: item.id,
                                featured: item.featured === 1 ? 0 : 1,
                              })
                            }
                            className={`text-xs ${
                              item.featured === 1
                                ? "text-amber-400 hover:text-amber-500"
                                : "text-muted-foreground"
                            }`}
                          >
                            <Star
                              className="w-3.5 h-3.5 mr-1 inline"
                              fill={
                                item.featured === 1 ? "currentColor" : "none"
                              }
                            />
                            {item.featured === 1 ? "Destacado" : "Destacar"}
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => startEdit(item)}
                            className="text-xs text-primary hover:bg-primary/10"
                          >
                            <Pencil className="w-3.5 h-3.5 mr-1" />
                            Editar
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (
                                confirm(
                                  `¿Eliminar permanentemente "${item.title}"?`
                                )
                              ) {
                                deleteMutation.mutate({
                                  id: item.id,
                                });
                              }
                            }}
                            className="text-xs text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="w-3.5 h-3.5 mr-1" />
                            Eliminar
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  No hay trabajos registrados todavía. ¡Añade el primero usando
                  el formulario superior!
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
