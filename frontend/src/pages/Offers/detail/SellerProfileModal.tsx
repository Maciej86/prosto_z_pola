import { useTranslation } from 'react-i18next';
import { Avatar, Button, Modal } from '@mantine/core';
import { MapPin, MessageSquareText, Warehouse } from 'lucide-react';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import { ThumbsScore } from '../../Account/shared/ThumbsScore';
import { reputationPercent } from './reputation';
import classes from './SellerProfileModal.module.css';
import type { OfferSeller } from '../../../types/models';

/**
 * Profil sprzedawcy — kierunek „editorial / stragan": leśny daszek z markizą
 * (scallops), avatar-pieczęć, reputacja jako cenówka, bio jako cytat.
 * Widok-only; dane przychodzą gotowe z OfferSeller.
 */
export const SellerProfileModal = ({
  seller,
  opened,
  onClose,
  onReadReviews,
}: {
  seller: OfferSeller;
  opened: boolean;
  onClose: () => void;
  onReadReviews: () => void;
}) => {
  const { t } = useTranslation();

  const reviews = seller.thumbsUp + seller.thumbsDown;
  const percent = reputationPercent(seller.thumbsUp, seller.thumbsDown);
  const avatarSrc = seller.avatarUrl ? assetUrl(thumbUrlOf(seller.avatarUrl)) : null;

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t('offer.sections.seller')}
      centered
      size={560}
      radius={24}
      padding={0}
      withCloseButton={false}
      overlayProps={{ blur: 3, backgroundOpacity: 0.5, color: '#20271f' }}
      styles={{
        header: { display: 'none' },
        body: { padding: 0 },
        content: { overflow: 'hidden', borderRadius: 24 },
      }}
    >
      <div className={classes.shell}>
        {/* ── Daszek (awning) ── */}
        <div className={classes.hero}>
          <div className={classes.grain} />
          <span className={classes.eyebrow}>{t('offer.sections.seller')}</span>

          <button
            type="button"
            className={classes.close}
            onClick={onClose}
            aria-label={t('offer.close')}
          >
            ×
          </button>

          <div className={classes.scallops} aria-hidden />
        </div>

        {/* ── Avatar-pieczęć ── */}
        <div className={classes.avatarWrap}>
          <Avatar src={avatarSrc} size={84} radius="50%" className={classes.avatar}>
            🧑‍🌾
          </Avatar>
        </div>

        {/* ── Ciało ── */}
        <div className={classes.body}>
          {/* Tożsamość */}
          <div>
            <h2 className={classes.name}>{seller.displayName}</h2>
            {seller.farmName && <p className={classes.farm}>{seller.farmName}</p>}
          </div>

          {/* Reputacja + aktywne oferty */}
          {percent === null ? (
            <p className={classes.noReviews}>{t('offer.seller.noReviews')}</p>
          ) : (
            <div>
              <div className={classes.stats}>
                <div className={classes.repTag}>
                  <span className={classes.repPercent}>{percent}%</span>
                  <span className={classes.repCaption}>{t('offer.seller.reputation')}</span>
                </div>
                <div className={classes.statsSide}>
                  <span className={classes.statsReviews}>
                    {t('offer.seller.reviews', { count: reviews })}
                  </span>
                  <ThumbsScore up={seller.thumbsUp} down={seller.thumbsDown} size={16} />
                </div>
                <div className={classes.statsAction}>
                  <Button
                    variant="light"
                    color="forest"
                    radius="md"
                    leftSection={<MessageSquareText size={16} />}
                    onClick={onReadReviews}
                  >
                    {t('offer.seller.readReviews')}
                  </Button>
                  <span className={classes.offersChip}>
                    📦 {t('offer.seller.activeOffers', { count: seller.activeOffers })}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Adres */}
          {seller.locAddress && (
            <div>
              <hr className={classes.divider} />
              <span className={classes.label}>
                <MapPin size={14} color="#e0a219" />
                {t('offer.seller.address')}
              </span>
              <p className={classes.addressText}>{seller.locAddress}</p>
            </div>
          )}

          {/* Bio */}
          {seller.bio && (
            <div>
              <hr className={classes.divider} />
              <span className={classes.label}>
                <Warehouse size={14} color="#e0a219" />
                {t('offer.seller.farm')}
              </span>
              <div
                className={classes.bioText}
                dangerouslySetInnerHTML={{ __html: seller.bio }}
              />
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
