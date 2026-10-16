import { MetaChannelPage } from "../meta-channel";

export default function Page({ searchParams }: PageProps<"/connections/whatsapp">) {
  return <MetaChannelPage channel="whatsapp" searchParams={searchParams} />;
}