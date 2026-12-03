import ptcBannerImage from '../images/bagong pic.jpg';

export function PtcBannerSection() {
  return (
    <section className="w-full pt-4 pb-4">
      <img
        src={ptcBannerImage}
        alt="Pateros Technological College campus"
        className="block h-[50vh] min-h-[220px] max-h-[520px] w-full border-y border-stone-200 object-cover object-[center_32%]"
      />
    </section>
  );
}
