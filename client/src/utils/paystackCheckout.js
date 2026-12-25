import { api } from './api';

/**
 * Triggers Paystack checkout flow.
 * If live/valid test keys are configured, it invokes official window.PaystackPop.setup.
 * If keys are in simulation/sample mode, it triggers the interactive simulation modal.
 */
export async function startPaystackPayment({
  order,
  user,
  setModalState,
  onSuccess,
  onError,
  onClose,
}) {
  try {
    const userEmail = user?.email || 'customer@primehomes.com';
    const initRes = await api.initializePayment(order.id, {
      email: userEmail,
      callbackUrl: window.location.origin + '/orders',
    });

    if (!initRes || !initRes.success) {
      throw new Error(initRes?.message || 'Could not initialize Paystack transaction.');
    }

    const isRealPaystackKey = initRes.publicKey && 
      !initRes.publicKey.includes('sample') && 
      !initRes.isSimulation &&
      typeof window !== 'undefined' &&
      typeof window.PaystackPop !== 'undefined';

    if (isRealPaystackKey) {
      // Use official Paystack Inline Popup
      const handler = window.PaystackPop.setup({
        key: initRes.publicKey,
        email: userEmail,
        amount: initRes.amountKobo,
        ref: initRes.reference,
        currency: initRes.currency || 'NGN',
        callback: async function (response) {
          try {
            const verifyRef = response.reference || initRes.reference;
            const verifyRes = await api.verifyPayment(verifyRef);
            if (verifyRes.success && onSuccess) {
              onSuccess(verifyRes);
            } else if (onError) {
              onError(new Error(verifyRes.message || 'Payment verification failed.'));
            }
          } catch (err) {
            if (onError) onError(err);
          }
        },
        onClose: function () {
          if (onClose) onClose();
        },
      });

      handler.openIframe();
    } else {
      // Open Paystack Checkout Modal
      if (setModalState) {
        setModalState({
          paymentData: initRes,
          order,
          user,
        });
      }
    }
  } catch (err) {
    if (onError) onError(err);
    else alert(`Payment initialization failed: ${err.message}`);
  }
}
