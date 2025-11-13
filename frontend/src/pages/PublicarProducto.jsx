import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import Alert from "../components/Alert";
import { useAuth } from "../context/AuthContext";
import { useShop } from "../context/ShopContext";
import { useToast } from "../context/ToastContext";

const CATEGORY_OPTIONS = [
  { value: "Cuentas", label: "Cuenta gamer" },
  { value: "Ítems", label: "Ítem digital" },
  { value: "Diseños", label: "Diseño creativo" },
  { value: "Coaching", label: "Coaching / Entrenamiento" },
  { value: "Servicios Creativos", label: "Servicio creativo" },
];

const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });

export default function PublicarProducto() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { publishProduct } = useShop();
  const { addToast } = useToast();

  const [formState, setFormState] = useState({
    title: "",
    description: "",
    category: CATEGORY_OPTIONS[0].value,
    price: "",
    deliveryTimeHours: "",
    stock: "",
  });
  const [imagePreview, setImagePreview] = useState(null);
  const [imageData, setImageData] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormState((prev) => ({ ...prev, [name]: value }));
  };

  const handleImageChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      setImagePreview(null);
      setImageData(null);
      setImageFile(null);
      return;
    }

    if (!file.type.startsWith("image/")) {
      setError("Selecciona un archivo de imagen válido");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setImagePreview(URL.createObjectURL(file));
      setImageData(dataUrl);
      setImageFile(file);
    } catch (fileError) {
      console.error("No pudimos leer la imagen", fileError);
      setError("No pudimos procesar la imagen seleccionada");
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccessMessage("");

    if (!isAuthenticated) {
      setError("Inicia sesión para publicar en el marketplace");
      return;
    }

    if (!formState.title || !formState.description || !formState.price) {
      setError("Completa los campos obligatorios");
      return;
    }

    const numericPrice = Number(formState.price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setError("El precio debe ser mayor a cero");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        name: formState.title.trim(),
        description: formState.description.trim(),
        category: formState.category,
        price: numericPrice,
        imageUrl: imageData,
        deliveryTimeHours: formState.deliveryTimeHours
          ? Number(formState.deliveryTimeHours)
          : undefined,
        stock: formState.stock ? Number(formState.stock) : undefined,
      };

      const product = await publishProduct({ ...payload, imageFile });
      setSuccessMessage("Producto publicado y en revisión de seguridad");
      addToast("Producto publicado", "success");
      setFormState({
        title: "",
        description: "",
        category: CATEGORY_OPTIONS[0].value,
        price: "",
        deliveryTimeHours: "",
        stock: "",
      });
      setImagePreview(null);
      setImageData(null);
      setTimeout(() => {
        navigate(`/productos/${product.id}`);
      }, 1200);
    } catch (submitError) {
      console.error("Error al publicar producto", submitError);
      setError(
        submitError.response?.data?.message ||
          "No pudimos publicar tu producto. Intenta nuevamente."
      );
      addToast("No pudimos publicar tu producto", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-slate-100 px-4 py-10">
      <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-2xl border border-slate-200">
        <h1 className="text-3xl font-semibold text-slate-900 mb-6">
          Publica tu oferta digital en Project G
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Cuida que la información coincida con el activo que ofreces. Nuestro equipo
          valida cada publicación para evitar fraudes.
        </p>
        {error && <Alert type="error" message={error} />}
        {successMessage && <Alert type="success" message={successMessage} />}

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div>
            <label htmlFor="title" className="block text-sm font-medium text-slate-700">
              Título del anuncio
            </label>
            <input
              id="title"
              name="title"
              type="text"
              required
              maxLength={120}
              placeholder="Ej: Cuenta Valorant Radiant, logo animado Twitch..."
              className="mt-1 w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={formState.title}
              onChange={handleChange}
            />
          </div>

          <div>
            <label
              htmlFor="description"
              className="block text-sm font-medium text-slate-700"
            >
              Descripción detallada
            </label>
            <textarea
              id="description"
              name="description"
              required
              minLength={30}
              placeholder="Describe autenticidad, procesos de entrega y condiciones del servicio."
              className="mt-1 w-full border border-slate-300 rounded-lg px-4 py-2 h-32 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={formState.description}
              onChange={handleChange}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="category" className="block text-sm font-medium text-slate-700">
                Categoría
              </label>
              <select
                id="category"
                name="category"
                className="mt-1 w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={formState.category}
                onChange={handleChange}
              >
                {CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="price" className="block text-sm font-medium text-slate-700">
                Precio (CLP)
              </label>
              <input
                id="price"
                name="price"
                type="number"
                required
                min="0"
                step="100"
                className="mt-1 w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={formState.price}
                onChange={handleChange}
              />
            </div>

            <div>
              <label
                htmlFor="deliveryTimeHours"
                className="block text-sm font-medium text-slate-700"
              >
                Tiempo de entrega (horas)
              </label>
              <input
                id="deliveryTimeHours"
                name="deliveryTimeHours"
                type="number"
                min="1"
                step="1"
                className="mt-1 w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={formState.deliveryTimeHours}
                onChange={handleChange}
              />
            </div>

            <div>
              <label htmlFor="stock" className="block text-sm font-medium text-slate-700">
                Stock disponible
              </label>
              <input
                id="stock"
                name="stock"
                type="number"
                min="0"
                step="1"
                className="mt-1 w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={formState.stock}
                onChange={handleChange}
              />
            </div>
          </div>

          <div>
            <label htmlFor="image" className="block text-sm font-medium text-slate-700">
              Portada de la oferta
            </label>
            <input
              id="image"
              name="image"
              type="file"
              accept="image/*"
              className="mt-1 w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
              onChange={handleImageChange}
            />
            {imagePreview && (
              <img
                src={imagePreview}
                alt="Vista previa"
                className="mt-4 h-48 w-full object-cover rounded-lg border"
              />
            )}
            <p className="text-xs text-slate-500 mt-2">
              Recomendamos imágenes 1200x800 px, sin logos de terceros.
            </p>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-indigo-600 text-white py-3 rounded-lg font-medium hover:bg-indigo-700 transition disabled:opacity-60"
          >
            {isSubmitting ? "Publicando..." : "Publicar anuncio"}
          </button>
        </form>
      </div>
    </div>
  );
}









