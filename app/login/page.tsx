import LoginForm from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const initialError =
    params.error === "link"
      ? "Ссылка для входа устарела или уже была использована — запросите новую."
      : undefined;

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-16 text-center">
      <h1 className="font-heading text-3xl text-snow-100">Вход в Тайный офис Санты</h1>
      <p className="text-sm text-snow-200/75">
        Никаких паролей — укажите рабочую почту, и мы пришлём волшебную ссылку для входа.
      </p>
      <LoginForm initialError={initialError} />
    </div>
  );
}
